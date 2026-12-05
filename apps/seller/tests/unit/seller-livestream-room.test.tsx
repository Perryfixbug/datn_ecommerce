import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import type { Livestream } from "@/components/seller-growth/livestream-helpers"
import { SellerLivestreamRoom } from "@/components/seller-growth/livestream-room"

import seller from "../../messages/vi/seller.json"
import sellerGrowth from "../../messages/vi/sellerGrowth.json"
import { FakeEventSource } from "../mocks/fake-event-source"
import { server } from "../mocks/server"
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/livestreams/77",
}))

// WebRTC giả: jsdom không có RTCPeerConnection. Bắt tay WHIP thành công thì kết nối
// chuyển "connected" như trình duyệt thật.
const rtc = vi.hoisted(() => {
  const peers: {
    transceivers: { track: unknown; init: unknown }[]
    closed: boolean
    connectionState: string
    listeners: Map<string, () => void>
  }[] = []
  return {
    peers,
    negotiate: vi.fn(
      async (
        pc: { connectionState: string; listeners: Map<string, () => void> },
        ...signal: [url: string, headers: Record<string, string>]
      ) => {
        void signal
        pc.connectionState = "connected"
        pc.listeners.get("connectionstatechange")?.()
      }
    ),
  }
})

vi.mock("@shared/ui/lib/webrtc-signal", () => ({
  negotiate: rtc.negotiate,
  preferH264: vi.fn(),
  basicAuth: (user: string, password: string) => ({
    Authorization: `Basic ${user}:${password}`,
  }),
}))

class FakePeer {
  transceivers: { track: unknown; init: unknown }[] = []
  closed = false
  connectionState = "new"
  listeners = new Map<string, () => void>()
  constructor() {
    rtc.peers.push(this)
  }
  addTransceiver(track: unknown, init: unknown) {
    this.transceivers.push({ track, init })
    return {}
  }
  addEventListener(event: string, fn: () => void) {
    this.listeners.set(event, fn)
  }
  getSenders() {
    return []
  }
  close() {
    this.closed = true
  }
}

const STORES = "http://localhost:3000/api/v1/seller/stores"
const API = `${STORES}/7/livestreams/77`
const room = sellerGrowth.sellerGrowth.livestreamRoom

const product = (id: string, name: string) => ({
  productId: id,
  productCode: null,
  name,
  imageUrl: null,
  minPrice: "100000",
  status: "Hien" as const,
})

const stream: Livestream = {
  streamId: "77",
  title: "Xả kho ghế gỗ",
  coverImageUrl: "https://cdn.test/cover.jpg",
  source: "OBS",
  status: "ChuanBi",
  pinnedProductId: null,
  viewerCount: 0,
  peakViewerCount: 0,
  commentCount: 0,
  startedAt: null,
  endedAt: null,
  createdAt: "2026-12-05T10:00:00.000Z",
  products: [product("100", "Ghế gỗ sồi"), product("101", "Bàn trà")],
}

const ingest = {
  rtmpUrl: "rtmp://media.test:1935/",
  streamKey: "live77?user=anha&pass=SECRETKEY1234",
  whipUrl: "http://media.test/live77/whip",
  publishUser: "anha",
  publishPassword: "SECRETKEY1234",
  width: 1280,
  height: 720,
  maxFramerate: 30,
  maxBitrateKbps: 3500,
}

/** Phiên trên "máy chủ" giả: các handler ghi đè bằng `set` để GET trả bản mới. */
function useRoom(initial: Livestream) {
  let current = initial
  server.use(
    http.get(STORES, () =>
      HttpResponse.json({
        items: [
          {
            storeId: "7",
            name: "Gỗ Việt",
            code: "CH0007",
            province: "Hà Nội",
            status: "HoatDong",
            verificationStatus: "DaXacMinh",
          },
        ],
        total: 1,
      })
    ),
    http.get(API, () => HttpResponse.json(current)),
    http.get(`${API}/ingest`, () => HttpResponse.json(ingest))
  )
  return {
    set: (next: Livestream) => {
      current = next
      return next
    },
  }
}

function renderRoom() {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...seller, ...sellerGrowth }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <SellerLivestreamRoom streamId="77" />
    </NextIntlClientProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  rtc.peers.length = 0
  vi.stubGlobal("RTCPeerConnection", FakePeer)
  FakeEventSource.reset()
  vi.stubGlobal("EventSource", FakeEventSource)
})

it("OBS: che stream key, bắt đầu phiên rồi kết thúc sau khi xác nhận", async () => {
  const state = useRoom(stream)
  server.use(
    http.post(`${API}/start`, () =>
      HttpResponse.json(
        state.set({
          ...stream,
          status: "DangPhat",
          startedAt: "2026-12-05T10:05:00.000Z",
        })
      )
    ),
    http.post(`${API}/end`, () =>
      HttpResponse.json(
        state.set({
          ...stream,
          status: "DaKetThuc",
          startedAt: "2026-12-05T10:05:00.000Z",
          endedAt: "2026-12-05T11:05:00.000Z",
          peakViewerCount: 30,
          commentCount: 4,
        })
      )
    )
  )
  renderRoom()

  const key = await screen.findByLabelText(room.obs.key)
  expect(screen.getByLabelText(room.obs.server)).toHaveValue(ingest.rtmpUrl)
  expect(key).not.toHaveValue(ingest.streamKey)
  expect((key as HTMLInputElement).value.endsWith("1234")).toBe(true)
  fireEvent.click(screen.getByRole("button", { name: room.obs.showKey }))
  expect(key).toHaveValue(ingest.streamKey)
  expect(screen.getByText("Độ phân giải 1280×720, 30 fps")).toBeInTheDocument()

  fireEvent.click(screen.getByRole("button", { name: room.obs.start }))
  expect(await screen.findByText(room.obs.onAir)).toBeInTheDocument()

  fireEvent.click(screen.getByRole("button", { name: room.end }))
  const dialog = await screen.findByRole("alertdialog")
  fireEvent.click(within(dialog).getByRole("button", { name: room.end }))
  expect(
    await screen.findByText(
      "Phiên đã kết thúc · 30 người xem cao nhất · 4 bình luận."
    )
  ).toBeInTheDocument()
  expect(screen.queryByLabelText(room.obs.key)).not.toBeInTheDocument()
})

it("OBS: báo lỗi khi máy chủ media chưa nhận luồng", async () => {
  useRoom(stream)
  server.use(
    http.post(`${API}/start`, () =>
      HttpResponse.json(
        {
          error: {
            code: "STREAM_NOT_RECEIVED",
            message: "Chưa nhận được tín hiệu phát",
          },
        },
        { status: 409 }
      )
    )
  )
  renderRoom()

  fireEvent.click(await screen.findByRole("button", { name: room.obs.start }))
  expect(await screen.findByRole("alert")).toBeInTheDocument()
})

it("ghim, bỏ sản phẩm và ẩn bình luận", async () => {
  const bodies: unknown[] = []
  const state = useRoom({ ...stream, status: "DangPhat" })
  server.use(
    http.put(`${API}/products`, async ({ request }) => {
      const body = (await request.json()) as {
        productIds: string[]
        pinnedProductId: string | null
      }
      bodies.push(body)
      return HttpResponse.json(
        state.set({
          ...stream,
          status: "DangPhat",
          pinnedProductId: body.pinnedProductId,
          products: stream.products.filter((item) =>
            body.productIds.includes(item.productId)
          ),
        })
      )
    }),
    http.post(
      `${API}/comments/5/hide`,
      () => new HttpResponse(null, { status: 204 })
    )
  )
  renderRoom()

  // Luồng SSE của người bán gửi cả bình luận đã ẩn kèm cờ hidden.
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  const source = FakeEventSource.latest()!
  expect(source.url).toBe(
    "/api/v1/seller/stores/7/livestreams/77/comments/stream"
  )
  source.emit("open")
  expect(screen.getByText(room.comments.empty)).toBeInTheDocument()
  source.emit("comment", {
    commentId: "5",
    authorName: "N***n",
    content: "Giá bao nhiêu?",
    createdAt: "2026-12-05T10:06:00.000Z",
  })
  source.emit("comment", {
    commentId: "6",
    authorName: "B***h",
    content: "Spam",
    createdAt: "2026-12-05T10:07:00.000Z",
    hidden: true,
  })
  expect(screen.getAllByText(room.comments.hiddenLabel)).toHaveLength(1)

  fireEvent.click(
    await screen.findByRole("button", { name: "Ghim Ghế gỗ sồi" })
  )
  expect(
    await screen.findByRole("button", { name: "Bỏ ghim Ghế gỗ sồi" })
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Bỏ Bàn trà khỏi phiên" }))
  await waitFor(() => expect(bodies).toHaveLength(2))
  expect(bodies).toEqual([
    { productIds: ["100", "101"], pinnedProductId: "100" },
    { productIds: ["100"], pinnedProductId: "100" },
  ])

  fireEvent.click(
    await screen.findByRole("button", { name: "Ẩn bình luận của N***n" })
  )
  await waitFor(() =>
    expect(screen.getAllByText(room.comments.hiddenLabel)).toHaveLength(2)
  )
  // Sự kiện hide từ máy chủ (ví dụ tab khác ẩn) chỉ đánh dấu, không xóa.
  source.emit("hide", { commentId: "5" })
  expect(screen.getByText("Giá bao nhiêu?")).toBeInTheDocument()
})

it("Camera: mở thiết bị, phát 720p qua WHIP rồi tự bắt đầu phiên", async () => {
  const track = (kind: string) => ({
    kind,
    stop: vi.fn(),
    getSettings: () => ({ deviceId: `${kind}-1` }),
  })
  const video = track("video")
  const audio = track("audio")
  const media = {
    getTracks: () => [video, audio],
    getVideoTracks: () => [video],
    getAudioTracks: () => [audio],
  }
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => media),
      enumerateDevices: vi.fn(async () => [
        { kind: "videoinput", deviceId: "cam-1", label: "Webcam" },
        { kind: "audioinput", deviceId: "mic-1", label: "" },
      ]),
    },
  })
  const started = vi.fn()
  const state = useRoom({ ...stream, source: "Camera" })
  server.use(
    http.post(`${API}/start`, () => {
      started()
      return HttpResponse.json(
        state.set({ ...stream, source: "Camera", status: "DangPhat" })
      )
    })
  )
  renderRoom()

  fireEvent.click(
    await screen.findByRole("button", { name: room.camera.enable })
  )
  fireEvent.click(
    await screen.findByRole("button", { name: room.camera.goLive })
  )
  await waitFor(() => expect(started).toHaveBeenCalledTimes(1))
  // Gửi 720p tối đa 3.500 kbps qua WHIP, xác thực bằng mật khẩu phát của phiên.
  expect(rtc.negotiate).toHaveBeenCalledWith(
    expect.any(FakePeer),
    ingest.whipUrl,
    { Authorization: "Basic anha:SECRETKEY1234" }
  )
  const peer = rtc.peers[0]!
  expect(peer.transceivers).toEqual([
    {
      track: video,
      init: {
        direction: "sendonly",
        streams: [media],
        sendEncodings: [{ maxBitrate: 3_500_000, maxFramerate: 30 }],
      },
    },
    { track: audio, init: { direction: "sendonly", streams: [media] } },
  ])
  expect(screen.getByRole("option", { name: "Webcam" })).toBeInTheDocument()
  expect(
    screen.getByRole("option", { name: "audioinput 1" })
  ).toBeInTheDocument()
  expect(await screen.findAllByText(room.camera.onAir)).not.toHaveLength(0)

  fireEvent.click(screen.getByRole("button", { name: room.camera.pause }))
  expect(peer.closed).toBe(true)
})
