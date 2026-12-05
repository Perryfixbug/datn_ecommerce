// Bắt tay WHIP (phát) / WHEP (xem) với máy chủ media theo RFC 9725, dùng chung kênh
// người bán và storefront. Không dùng trickle ICE: chờ thu thập ứng viên xong (tối đa
// vài giây) rồi gửi một offer đầy đủ, máy chủ trả answer kèm ứng viên của nó.

/** Lỗi từ máy chủ media khi bắt tay; `status` là mã HTTP. */
export class SignalError extends Error {
  constructor(readonly status: number) {
    super(`WebRTC signaling failed with HTTP ${status}`)
    this.name = "SignalError"
  }
}

/** Chờ trình duyệt thu thập xong ứng viên ICE; quá thời gian thì gửi những gì đã có. */
export function waitIceGathering(pc: RTCPeerConnection, timeoutMs = 2000) {
  if (pc.iceGatheringState === "complete") return Promise.resolve()
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      pc.removeEventListener("icegatheringstatechange", check)
      resolve()
    }
    const check = () => {
      if (pc.iceGatheringState === "complete") done()
    }
    const timer = setTimeout(done, timeoutMs)
    pc.addEventListener("icegatheringstatechange", check)
  })
}

/** Gửi offer tới URL WHIP/WHEP và áp answer của máy chủ. */
export async function negotiate(
  pc: RTCPeerConnection,
  url: string,
  headers: Record<string, string> = {},
  fetcher: typeof fetch = fetch
) {
  await pc.setLocalDescription(await pc.createOffer())
  await waitIceGathering(pc)
  const response = await fetcher(url, {
    method: "POST",
    headers: { "Content-Type": "application/sdp", ...headers },
    body: pc.localDescription?.sdp ?? "",
  })
  if (!response.ok) throw new SignalError(response.status)
  await pc.setRemoteDescription({ type: "answer", sdp: await response.text() })
}

/** Header Basic auth cho WHIP (MediaMTX nhận user/mật khẩu phát qua Authorization). */
export function basicAuth(user: string, password: string) {
  return { Authorization: `Basic ${btoa(`${user}:${password}`)}` }
}

/**
 * Ưu tiên H264 khi phát: máy chủ chép thẳng video 720p cho người xem và chuyển mã
 * 480p từ H264, nên tránh VP8/VP9. Trình duyệt không hỗ trợ đổi thứ tự thì giữ nguyên.
 */
export function preferH264(transceiver: RTCRtpTransceiver) {
  const capabilities =
    typeof RTCRtpSender !== "undefined" && "getCapabilities" in RTCRtpSender
      ? RTCRtpSender.getCapabilities("video")
      : null
  if (!capabilities || !("setCodecPreferences" in transceiver)) return
  const h264 = capabilities.codecs.filter(
    (codec) => codec.mimeType.toLowerCase() === "video/h264"
  )
  if (!h264.length) return
  const baseline = (codec: RTCRtpCodec) =>
    /profile-level-id=42/i.test(codec.sdpFmtpLine ?? "") ? 0 : 1
  const rest = capabilities.codecs.filter(
    (codec) => codec.mimeType.toLowerCase() !== "video/h264"
  )
  transceiver.setCodecPreferences([
    ...[...h264].sort((a, b) => baseline(a) - baseline(b)),
    ...rest,
  ])
}
