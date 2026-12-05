"use client"

import { negotiate } from "@shared/ui/lib/webrtc-signal"
import { Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"

import {
  LIVE_QUALITIES,
  type LivePlayback,
  type LiveQuality,
} from "./live-helpers"

/**
 * Trình phát WebRTC (WHEP) cho phiên đang phát. Máy chủ media có hai luồng: 720p (video
 * gốc) và 480p (chuyển mã); mặc định 720p, người xem tự chuyển. Video bắt đầu ở chế độ
 * tắt tiếng để trình duyệt cho tự phát; người xem bật tiếng bằng thanh điều khiển.
 */
export function LivePlayer({
  playback,
  title,
}: {
  playback: LivePlayback
  title: string
}) {
  const t = useTranslations("live.player")
  const video = useRef<HTMLVideoElement>(null)
  const [quality, setQuality] = useState<LiveQuality>("hd")
  const url = quality === "hd" ? playback.hdUrl : playback.sdUrl
  // Trạng thái gắn với URL: đổi chất lượng thì tự quay về "đang tải".
  const [result, setResult] = useState<{
    url: string
    state: "playing" | "error"
  }>()
  const state = result?.url === url ? result.state : "loading"

  useEffect(() => {
    let closed = false
    let pc: RTCPeerConnection | null = null
    const fail = () => {
      if (!closed) setResult({ url, state: "error" })
    }
    void (async () => {
      try {
        // Trình duyệt không có WebRTC thì ném lỗi ngay tại đây.
        pc = new RTCPeerConnection()
        const stream = new MediaStream()
        pc.addTransceiver("video", { direction: "recvonly" })
        pc.addTransceiver("audio", { direction: "recvonly" })
        pc.addEventListener("track", (event) => {
          stream.addTrack(event.track)
          if (video.current && video.current.srcObject !== stream)
            video.current.srcObject = stream
        })
        const peer = pc
        peer.addEventListener("connectionstatechange", () => {
          if (peer.connectionState === "failed") fail()
        })
        await negotiate(peer, url)
      } catch {
        fail()
      }
    })()
    return () => {
      closed = true
      pc?.close()
    }
  }, [url])

  return (
    <div className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          controls
          aria-label={title}
          onPlaying={() => setResult({ url, state: "playing" })}
          className="size-full object-contain"
        />
        {state === "loading" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-white/80">
            <Loader2 aria-hidden className="size-8 animate-spin" />
            <span className="sr-only">{t("loading")}</span>
          </div>
        )}
        {state === "error" && (
          <div
            role="alert"
            className="absolute inset-0 grid place-items-center bg-black/70 px-6 text-center text-sm text-white"
          >
            {t("error")}
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label={t("quality")}
        className="flex items-center gap-2 text-sm"
      >
        <span className="text-[#6b6863]">{t("quality")}</span>
        {LIVE_QUALITIES.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={quality === item.value}
            onClick={() => setQuality(item.value)}
            className="h-8 rounded-full border border-[#d8ccbe] px-3 font-semibold text-[#252821] aria-pressed:border-[#247456] aria-pressed:bg-[#e3efe8] aria-pressed:text-[#163a2d]"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}
