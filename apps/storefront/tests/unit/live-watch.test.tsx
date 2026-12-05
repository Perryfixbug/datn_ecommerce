import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import type { PublicLivestream } from "@/components/live/live-helpers"
import { LiveWatch } from "@/components/live/live-watch"

import base from "../../messages/vi.json"
import engage from "../../messages/vi/engage.json"
import live from "../../messages/vi/live.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"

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
})

it("phát video, chỉ cho chọn 720p/480p và hiện sản phẩm ghim", async () => {
  server.use(
    http.get(API, () => HttpResponse.json(stream)),
    http.get(`${API}/comments`, () =>
      HttpResponse.json({ items: [comment("1", "Giá bao nhiêu?")] })
    )
  )
  renderWatch(stream, false)

  expect(await screen.findByText("Giá bao nhiêu?")).toBeInTheDocument()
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
    http.get(`${API}/comments`, () => HttpResponse.json({ items: [] })),
    http.post(`${API}/comments`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(comment("9", "Còn hàng không?"), {
        status: 201,
      })
    })
  )
  renderWatch(stream, true)

  expect(await screen.findByText("Chưa có bình luận.")).toBeInTheDocument()
  const input = screen.getByRole("textbox", { name: "Viết bình luận…" })
  expect(input.closest("form")).toHaveAttribute("method", "post")
  fireEvent.change(input, { target: { value: "  Còn hàng không?  " } })
  fireEvent.click(screen.getByRole("button", { name: "Gửi bình luận" }))

  await waitFor(() => expect(body).toEqual({ content: "Còn hàng không?" }))
  expect(await screen.findByText("Còn hàng không?")).toBeInTheDocument()
  expect(input).toHaveValue("")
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
  server.use(
    http.get(API, () => HttpResponse.json(ended)),
    http.get(`${API}/comments`, () => HttpResponse.json({ items: [] }))
  )
  renderWatch(ended, true)

  expect(screen.getByText("Buổi live đã kết thúc")).toBeInTheDocument()
  expect(
    screen.getByText("Buổi live đã kết thúc, không thể bình luận.")
  ).toBeInTheDocument()
  expect(screen.getByText("Người bán chưa gắn sản phẩm.")).toBeInTheDocument()
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  expect(rtc.negotiate).not.toHaveBeenCalled()
})
