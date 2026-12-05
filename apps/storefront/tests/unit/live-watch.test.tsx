import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import type { PublicLivestream } from "@/components/live/live-helpers"
import { LiveWatch } from "@/components/live/live-watch"

import base from "../../messages/vi.json"
import engage from "../../messages/vi/engage.json"
import live from "../../messages/vi/live.json"
import { FakeEventSource } from "../mocks/fake-event-source"
import { server } from "../mocks/server"
import {
  act,
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
} from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

// WebRTC giả: jsdom không có RTCPeerConnection; bắt tay WHEP được mock để kiểm tra URL.
const rtc = vi.hoisted(() => ({
  negotiate: vi.fn(async () => undefined),
  closed: 0,
}))

vi.mock("@shared/ui/lib/webrtc-signal", () => ({
  negotiate: rtc.negotiate,
}))

class FakePeer {
  signalingState = "stable"
  addTransceiver = vi.fn()
  addEventListener = vi.fn()
  close() {
    this.signalingState = "closed"
    rtc.closed += 1
  }
}

class FakeStream {
  addTrack = vi.fn()
}

const API = "http://localhost:3000/api/v1/livestreams/77"

const product = {
  productId: "100",
  productCode: null,
  name: "Ghế gỗ sồi",
  imageUrl: null,
  minPrice: "1500000",
  status: "Hien" as const,
}

const stream: PublicLivestream = {
  streamId: "77",
  title: "Xả kho ghế gỗ",
  coverImageUrl: "https://cdn.test/cover.jpg",
  viewerCount: 12,
  startedAt: "2026-12-05T10:00:00.000Z",
  store: { storeId: "10", code: null, name: "Gỗ Việt", imageUrl: null },
  status: "DangPhat",
  playback: {
    hdUrl: "http://media.test/live77_hd/whep",
    sdUrl: "http://media.test/live77_sd/whep",
  },
  endedAt: null,
  pinnedProduct: product,
  products: [product],
}

const comment = (id: string, content: string) => ({
  commentId: id,
  authorName: "N***n",
  content,
  createdAt: "2026-12-05T10:01:00.000Z",
})

function renderWatch(initial: PublicLivestream, signedIn: boolean) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...base, ...engage, ...live }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <LiveWatch initial={initial} signedIn={signedIn} />
    </NextIntlClientProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  rtc.closed = 0
  vi.stubGlobal("RTCPeerConnection", FakePeer)
  vi.stubGlobal("MediaStream", FakeStream)
  FakeEventSource.reset()
  vi.stubGlobal("EventSource", FakeEventSource)
})

it("phát video, chỉ cho chọn 720p/480p và hiện sản phẩm ghim", async () => {
  server.use(http.get(API, () => HttpResponse.json(stream)))
  renderWatch(stream, false)

  // Bình luận đến qua SSE; người bán ẩn thì gỡ khỏi màn hình người xem.
  const source = FakeEventSource.latest()!
  expect(source.url).toBe("/api/v1/livestreams/77/comments/stream")
  expect(screen.getByText("Đang tải bình luận…")).toBeInTheDocument()
  source.emit("open")
  expect(screen.getByText("Chưa có bình luận.")).toBeInTheDocument()
  source.emit("comment", comment("1", "Giá bao nhiêu?"))
  source.emit("comment", comment("2", "Spam"))
  source.emit("comment", comment("1", "Giá bao nhiêu?"))
  expect(screen.getAllByText("Giá bao nhiêu?")).toHaveLength(1)
  source.emit("hide", { commentId: "2" })
  expect(screen.queryByText("Spam")).not.toBeInTheDocument()
  // Mặc định xem 720p qua WHEP, người xem chuyển sang 480p thì bắt tay lại.
  expect(rtc.negotiate).toHaveBeenCalledWith(
    expect.any(FakePeer),
    stream.playback!.hdUrl
  )
  const hd = await screen.findByRole("button", { name: "720p" })
  expect(hd).toHaveAttribute("aria-pressed", "true")
  fireEvent.click(screen.getByRole("button", { name: "480p" }))
  await waitFor(() =>
    expect(rtc.negotiate).toHaveBeenLastCalledWith(
      expect.any(FakePeer),
      stream.playback!.sdUrl
    )
  )
  expect(rtc.closed).toBeGreaterThan(0)
  expect(screen.getByRole("button", { name: "480p" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  expect(screen.getByText("Đang ghim")).toBeInTheDocument()
  expect(screen.getByText("12 người xem")).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Xem và mua" })).toHaveAttribute(
    "href",
    "/products/100"
  )
  // Chưa đăng nhập: không có ô nhập, có link đăng nhập quay lại phiên.
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Đăng nhập" })).toHaveAttribute(
    "href",
    `/login?next=${encodeURIComponent("/live/77")}`
  )
})

it("người mua gửi bình luận đã bỏ khoảng trắng", async () => {
  let body: unknown
  server.use(
    http.get(API, () => HttpResponse.json(stream)),
    http.post(`${API}/comments`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(comment("9", "Còn hàng không?"), {
        status: 201,
      })
    })
  )
  renderWatch(stream, true)

  FakeEventSource.latest()!.emit("open")
  expect(await screen.findByText("Chưa có bình luận.")).toBeInTheDocument()
  const input = screen.getByRole("textbox", { name: "Viết bình luận…" })
  expect(input.closest("form")).toHaveAttribute("method", "post")
  fireEvent.change(input, { target: { value: "  Còn hàng không?  " } })
  fireEvent.click(screen.getByRole("button", { name: "Gửi bình luận" }))

  await waitFor(() => expect(body).toEqual({ content: "Còn hàng không?" }))
  expect(await screen.findByText("Còn hàng không?")).toBeInTheDocument()
  expect(input).toHaveValue("")
  // Máy chủ đẩy lại chính bình luận vừa gửi: không hiện trùng.
  FakeEventSource.latest()!.emit("comment", comment("9", "Còn hàng không?"))
  expect(screen.getAllByText("Còn hàng không?")).toHaveLength(1)
})

it("máy chủ báo phiên kết thúc: đóng luồng và khung nhập bình luận", async () => {
  server.use(http.get(API, () => HttpResponse.json(stream)))
  renderWatch(stream, true)
  const source = FakeEventSource.latest()!
  source.emit("open")
  source.emit("comment", comment("1", "Tạm biệt shop"))
  source.emit("end", {})
  expect(source.readyState).toBe(FakeEventSource.CLOSED)
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  expect(
    screen.getByText("Buổi live đã kết thúc, không thể bình luận.")
  ).toBeInTheDocument()
  expect(screen.getByText("Tạm biệt shop")).toBeInTheDocument()
})

it("mất kết nối hẳn sau vài lần thử thì báo cho người xem", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    server.use(http.get(API, () => HttpResponse.json(stream)))
    renderWatch(stream, false)
    for (let attempt = 0; attempt <= 3; attempt++) {
      const source = FakeEventSource.latest()!
      source.close()
      source.emit("error")
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000)
      })
    }
    expect(FakeEventSource.instances).toHaveLength(4)
    expect(
      screen.getByText("Mất kết nối bình luận. Hãy tải lại trang.")
    ).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

it("phiên đã kết thúc: không phát video và đóng bình luận", async () => {
  const ended = {
    ...stream,
    status: "DaKetThuc" as const,
    playback: null,
    pinnedProduct: null,
    products: [],
    endedAt: "2026-12-05T11:00:00.000Z",
  }
  server.use(http.get(API, () => HttpResponse.json(ended)))
  renderWatch(ended, true)

  expect(screen.getByText("Buổi live đã kết thúc")).toBeInTheDocument()
  expect(
    screen.getByText("Buổi live đã kết thúc, không thể bình luận.")
  ).toBeInTheDocument()
  expect(screen.getByText("Người bán chưa gắn sản phẩm.")).toBeInTheDocument()
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  expect(rtc.negotiate).not.toHaveBeenCalled()
  // Phiên đã kết thúc không mở luồng; bình luận không được lưu lại.
  expect(FakeEventSource.instances).toHaveLength(0)
  expect(
    screen.getByText("Bình luận không được lưu sau buổi live.")
  ).toBeInTheDocument()
})
