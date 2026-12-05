"use client"

import { basicAuth, negotiate, preferH264 } from "@shared/ui/lib/webrtc-signal"
import { Camera, Loader2, Radio, Square } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"

import { SellerNotice, sellerButton, sellerField } from "../seller/seller-ui"
import type { LivestreamIngest } from "./livestream-helpers"

type Phase = "idle" | "preview" | "starting" | "live"
type Device = { deviceId: string; label: string }
type Ref<T> = { current: T }

/** Đóng kết nối WebRTC và tắt camera/micro. */
function releaseAll(
  peer: Ref<RTCPeerConnection | null>,
  media: Ref<MediaStream | null>
) {
  peer.current?.close()
  peer.current = null
  media.current?.getTracks().forEach((track) => track.stop())
  media.current = null
}

/**
 * Phát bằng camera trình duyệt qua WebRTC (WHIP) lên máy chủ media: chọn camera/micro,
 * xem trước rồi phát 720p (1280×720, 30 fps, tối đa 3.500 kbps, ưu tiên H264). Khi
 * phiên kết thúc (`ended`) hoặc rời trang thì dừng phát và tắt thiết bị.
 */
export function CameraBroadcast({
  ingest,
  ended,
  onBroadcasting,
}: {
  ingest: LivestreamIngest
  ended: boolean
  /** Đã đẩy luồng lên máy chủ media: phòng điều khiển gọi API bắt đầu phiên. */
  onBroadcasting: () => void
}) {
  const t = useTranslations("sellerGrowth.livestreamRoom.camera")
  const video = useRef<HTMLVideoElement>(null)
  const peer = useRef<RTCPeerConnection | null>(null)
  const media = useRef<MediaStream | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [error, setError] = useState<string>()
  const [cameras, setCameras] = useState<Device[]>([])
  const [mics, setMics] = useState<Device[]>([])
  const [cameraId, setCameraId] = useState("")
  const [micId, setMicId] = useState("")

  const closePeer = () => {
    peer.current?.close()
    peer.current = null
  }

  // Dọn dẹp khi rời phòng điều khiển.
  useEffect(() => () => releaseAll(peer, media), [])

  // Phiên kết thúc (người bán bấm kết thúc hoặc hệ thống tự kết thúc): dừng phát.
  const [wasEnded, setWasEnded] = useState(ended)
  if (ended !== wasEnded) {
    setWasEnded(ended)
    if (ended) setPhase("idle")
  }
  useEffect(() => {
    if (ended) releaseAll(peer, media)
  }, [ended])

  // Đang phát thì hỏi lại khi đóng tab để không cắt live ngoài ý muốn.
  useEffect(() => {
    if (phase !== "live") return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [phase])

  async function openDevices(nextCamera = cameraId, nextMic = micId) {
    setError(undefined)
    if (
      typeof RTCPeerConnection === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError(t("unsupported"))
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(nextCamera ? { deviceId: { exact: nextCamera } } : {}),
          width: { ideal: ingest.width, max: ingest.width },
          height: { ideal: ingest.height, max: ingest.height },
          frameRate: { ideal: ingest.maxFramerate, max: ingest.maxFramerate },
        },
        audio: nextMic ? { deviceId: { exact: nextMic } } : true,
      })
      const devices = await navigator.mediaDevices.enumerateDevices()
      const list = (kind: MediaDeviceKind) =>
        devices
          .filter((device) => device.kind === kind)
          .map((device, index) => ({
            deviceId: device.deviceId,
            label: device.label || `${kind} ${index + 1}`,
          }))
      setCameras(list("videoinput"))
      setMics(list("audioinput"))
      setCameraId(stream.getVideoTracks()[0]?.getSettings().deviceId ?? "")
      setMicId(stream.getAudioTracks()[0]?.getSettings().deviceId ?? "")
      // Đang phát mà đổi thiết bị: thay track trên kết nối hiện có, không bắt tay lại.
      const senders = peer.current?.getSenders() ?? []
      for (const track of stream.getTracks()) {
        const sender = senders.find((item) => item.track?.kind === track.kind)
        await sender?.replaceTrack(track)
      }
      media.current?.getTracks().forEach((track) => track.stop())
      media.current = stream
      if (video.current) video.current.srcObject = stream
      setPhase((current) => (current === "idle" ? "preview" : current))
    } catch {
      setError(t("permission"))
    }
  }

  async function goLive() {
    const stream = media.current
    if (!stream) return
    setError(undefined)
    setPhase("starting")
    closePeer()
    const pc = new RTCPeerConnection()
    peer.current = pc
    try {
      for (const track of stream.getTracks()) {
        const transceiver = pc.addTransceiver(track, {
          direction: "sendonly",
          streams: [stream],
          ...(track.kind === "video"
            ? {
                sendEncodings: [
                  {
                    maxBitrate: ingest.maxBitrateKbps * 1000,
                    maxFramerate: ingest.maxFramerate,
                  },
                ],
              }
            : {}),
        })
        if (track.kind === "video") preferH264(transceiver)
      }
      pc.addEventListener("connectionstatechange", () => {
        if (peer.current !== pc) return
        if (pc.connectionState === "connected") {
          setPhase("live")
          onBroadcasting()
        }
        if (pc.connectionState === "failed") {
          closePeer()
          setPhase("preview")
          setError(t("startFailed"))
        }
      })
      await negotiate(
        pc,
        ingest.whipUrl,
        basicAuth(ingest.publishUser, ingest.publishPassword)
      )
    } catch {
      if (peer.current === pc) closePeer()
      setPhase("preview")
      setError(t("startFailed"))
    }
  }

  function stop() {
    closePeer()
    setPhase("preview")
  }

  return (
    <div className="space-y-4">
      <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
        <video
          ref={video}
          muted
          autoPlay
          playsInline
          aria-label={t("preview")}
          className="size-full object-contain"
        />
        {phase === "idle" && (
          <div className="absolute inset-0 grid place-items-center text-sm text-white/80">
            {t("off")}
          </div>
        )}
        {phase === "live" && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#d92d20] px-2.5 py-1 text-xs font-semibold text-white">
            <Radio size={12} aria-hidden />
            {t("onAir")}
          </span>
        )}
      </div>
      {phase !== "idle" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className={sellerField.label}>{t("cameraDevice")}</span>
            <select
              value={cameraId}
              disabled={phase === "starting"}
              onChange={(event) => {
                setCameraId(event.target.value)
                void openDevices(event.target.value, micId)
              }}
              className={sellerField.input}
            >
              {cameras.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className={sellerField.label}>{t("micDevice")}</span>
            <select
              value={micId}
              disabled={phase === "starting"}
              onChange={(event) => {
                setMicId(event.target.value)
                void openDevices(cameraId, event.target.value)
              }}
              className={sellerField.input}
            >
              {mics.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {error && (
        <SellerNotice tone="red" role="alert">
          {error}
        </SellerNotice>
      )}
      <div className="flex flex-wrap gap-3">
        {phase === "idle" && (
          <button
            type="button"
            className={sellerButton.outline}
            disabled={ended}
            onClick={() => void openDevices()}
          >
            <Camera size={16} aria-hidden />
            {t("enable")}
          </button>
        )}
        {(phase === "preview" || phase === "starting") && (
          <button
            type="button"
            className={sellerButton.primary}
            disabled={phase === "starting" || ended}
            onClick={() => void goLive()}
          >
            {phase === "starting" ? (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            ) : (
              <Radio size={16} aria-hidden />
            )}
            {t("goLive")}
          </button>
        )}
        {phase === "live" && (
          <button type="button" className={sellerButton.outline} onClick={stop}>
            <Square size={16} aria-hidden />
            {t("pause")}
          </button>
        )}
      </div>
      <p className={sellerField.hint}>{t("hint")}</p>
    </div>
  )
}
