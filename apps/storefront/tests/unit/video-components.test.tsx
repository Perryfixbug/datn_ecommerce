import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { MouseEventHandler, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  buildFeed,
  feedHref,
  feedKey,
  isLiveDetail,
  liveItem,
  mergeVideos,
  readSeen,
  seenStorageKey,
  suggestedVideos,
  unseenItems,
  videoItem,
  weightedShuffle,
  wheelStep,
  writeSeen,
} from "@/components/live/feed-helpers"
import type {
  LivestreamSummary,
  PublicLivestream,
} from "@/components/live/live-helpers"
import { MediaFeed } from "@/components/live/media-feed"
import { VideoCard } from "@/components/videos/video-card"
import {
  validId,
  type PublicShortVideo,
} from "@/components/videos/video-helpers"
import { VideoPlayer } from "@/components/videos/video-player"

import base from "../../messages/vi.json"
import engage from "../../messages/vi/engage.json"
import live from "../../messages/vi/live.json"
import { server } from "../mocks/server"
import {
  fireEvent,
  render,
  renderWithProviders,
  screen,
  waitFor,
} from "../test-utils"

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    onClick,
  }: {
    href: string
    children: ReactNode
    onClick?: MouseEventHandler<HTMLAnchorElement>
  }) => (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  ),
  getPathname: ({ href }: { href: string }) => href,
}))

const video = (id: string, store = "10"): PublicShortVideo => ({
  videoId: id,
  title: `Video ${id}`,
  caption: id === "1" ? "Mô tả video 1" : null,
  videoUrl: `https://res.cloudinary.com/demo/video/upload/${id}.mp4`,
  coverImageUrl: `https://res.cloudinary.com/demo/image/upload/${id}.jpg`,
  createdAt: "2026-12-05T10:00:00.000Z",
  store: { storeId: store, code: "CH10", name: "Gỗ Việt", imageUrl: null },
  products: [],
})

const summary = (id: string): LivestreamSummary => ({
  streamId: id,
  title: `Live ${id}`,
  coverImageUrl: "https://cdn.test/cover.jpg",
  viewerCount: 3,
  startedAt: "2026-12-05T10:00:00.000Z",
  store: { storeId: "10", code: null, name: "Gỗ Việt", imageUrl: null },
})

const messages = { ...base, ...engage, ...live }

function withIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

function renderFeed(props: Parameters<typeof MediaFeed>[0]) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={messages}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <MediaFeed {...props} />
    </NextIntlClientProvider>
  )
}

describe("logic feed livestream và video", () => {
  it("chỉ nhận ID số dương trên URL", () => {
    expect(validId("700")).toBe(true)
    expect(validId("0")).toBe(false)
    expect(validId("abc")).toBe(false)
    expect(validId(["700"])).toBe(false)
    expect(validId(undefined)).toBe(false)
  })

  it("mục mở từ URL đứng đầu và thay bản tóm tắt cùng mã", () => {
    const lives = [summary("5")]
    const videos = [video("1"), video("2")]
    expect(buildFeed(lives, videos).map(feedHref)).toEqual([
      "/live/5",
      "/videos/1",
      "/videos/2",
    ])
    expect(
      buildFeed(lives, videos, videoItem(video("2"))).map(feedHref)
    ).toEqual(["/videos/2", "/live/5", "/videos/1"])
    const ended = { ...summary("8"), playback: null } as PublicLivestream
    const pool = buildFeed([summary("8")], [], liveItem(ended))
    expect(pool).toHaveLength(1)
    expect(isLiveDetail(pool[0]!.kind === "live" ? pool[0]!.live : ended)).toBe(
      true
    )
    expect(isLiveDetail(summary("5"))).toBe(false)
  })

  it("thêm trang video sau và bỏ video trùng", () => {
    const pool = buildFeed([], [video("1")])
    expect(mergeVideos(pool, [video("1"), video("2")]).map(feedHref)).toEqual([
      "/videos/1",
      "/videos/2",
    ])
  })

  it("trộn ngẫu nhiên, livestream đứng đầu khoảng 5/6 số lần so với một video", () => {
    const pool = [videoItem(video("1")), liveItem(summary("5"))]
    // Cùng số ngẫu nhiên thì live (trọng số 5) có khóa nhỏ hơn nên đứng trước.
    expect(weightedShuffle(pool, () => 0.5).map(feedHref)).toEqual([
      "/live/5",
      "/videos/1",
    ])
    let liveFirst = 0
    const runs = 3000
    for (let run = 0; run < runs; run++)
      if (weightedShuffle(pool)[0]!.kind === "live") liveFirst++
    expect(liveFirst / runs).toBeGreaterThan(0.78)
    expect(liveFirst / runs).toBeLessThan(0.89)
  })

  it("chỉ lấy mục chưa xem và chưa xếp phía trước", () => {
    const pool = ["1", "2", "3"].map((id) => videoItem(video(id)))
    expect(
      unseenItems(pool, new Set(["video-1"]), new Set(["video-2"])).map(
        feedHref
      )
    ).toEqual(["/videos/3"])
  })

  it("lưu mục đã xem theo phạm vi feed, bỏ dữ liệu hỏng và giới hạn số lượng", () => {
    localStorage.clear()
    expect(seenStorageKey()).toBe("anha-feed-seen")
    expect(seenStorageKey("10")).toBe("anha-feed-seen:10")
    writeSeen("k", new Set(["video-1", "live-5"]))
    expect([...readSeen("k")]).toEqual(["video-1", "live-5"])
    writeSeen("k", new Set(Array.from({ length: 1005 }, (_, i) => `v-${i}`)))
    expect(readSeen("k").size).toBe(1000)
    expect(readSeen("k").has("v-1004")).toBe(true)
    localStorage.setItem("k", "{hỏng")
    expect(readSeen("k").size).toBe(0)
    localStorage.setItem("k", JSON.stringify({ a: 1 }))
    expect(readSeen("k").size).toBe(0)
    localStorage.setItem("k", JSON.stringify(["video-1", 2]))
    expect([...readSeen("k")]).toEqual(["video-1"])
    const spy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("đầy")
      })
    expect(() => writeSeen("k", new Set(["x"]))).not.toThrow()
    spy.mockRestore()
  })

  it("Mẹo hay lấy video sắp tới không trùng, bỏ phiên live và mục đang xem", () => {
    const items = [
      liveItem(summary("5")),
      ...["1", "2", "3", "4"].map((id) => videoItem(video(id))),
    ]
    expect(suggestedVideos(items, 0).map(({ index }) => index)).toEqual([
      1, 2, 3,
    ])
    expect(suggestedVideos(items, 3).map(({ index }) => index)).toEqual([
      4, 1, 2,
    ])
    // Lượt mới lặp lại video: chỉ gợi ý mỗi video một lần.
    const rounds = [...items, ...items.slice(1)]
    expect(suggestedVideos(rounds, 4).map(({ item }) => feedKey(item))).toEqual(
      ["video-1", "video-2", "video-3"]
    )
  })

  it("cuộn chuột nhỏ bị bỏ qua", () => {
    expect(wheelStep(60)).toBe(1)
    expect(wheelStep(-60)).toBe(-1)
    expect(wheelStep(10)).toBe(0)
  })
})

describe("giao diện feed", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/live")
    Element.prototype.scrollIntoView = vi.fn()
    localStorage.clear()
    // Số ngẫu nhiên cố định: live trước video, cùng loại giữ thứ tự trong tập mục.
    vi.spyOn(Math, "random").mockReturnValue(0.5)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("thẻ video dẫn tới trang xem và gian hàng", () => {
    withIntl(<VideoCard video={video("700")} />)
    expect(screen.getByRole("link", { name: "Video 700" })).toHaveAttribute(
      "href",
      "/videos/700"
    )
    expect(screen.getByRole("link", { name: "Gỗ Việt" })).toHaveAttribute(
      "href",
      expect.stringContaining("CH10")
    )
  })

  it("thẻ video trong trang gian hàng không lặp tên gian hàng", () => {
    withIntl(<VideoCard video={video("700")} showStore={false} />)
    expect(screen.queryByRole("link", { name: "Gỗ Việt" })).toBeNull()
  })

  it("trình phát báo lỗi và cho mở video trực tiếp khi không phát được", () => {
    const src = "https://cdn.example.com/a.mp4"
    withIntl(<VideoPlayer src={src} poster="/p.jpg" title="Bàn gỗ" />)
    const player = screen.getByLabelText("Bàn gỗ")
    expect(player).toHaveAttribute("src", src)
    expect(screen.queryByRole("alert")).toBeNull()
    fireEvent.error(player)
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Trình duyệt không phát được video này."
    )
    expect(
      screen.getByRole("link", { name: "Mở video trong tab mới" })
    ).toHaveAttribute("href", src)
  })

  it("nút lên/xuống, phím mũi tên và Mẹo hay chuyển video, URL đổi theo", () => {
    renderFeed({
      pool: buildFeed(
        [],
        ["1", "2", "3"].map((id) => video(id))
      ),
      nextCursor: null,
      signedIn: false,
    })
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 1" })
    ).toBeInTheDocument()
    expect(screen.getByText("Mô tả video 1")).toBeInTheDocument()
    expect(screen.getByText("Video chưa gắn sản phẩm.")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Nội dung trước" })
    ).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Nội dung tiếp theo" }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 2" })
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe("/videos/2")

    fireEvent.keyDown(window, { key: "ArrowDown" })
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 3" })
    ).toBeInTheDocument()
    // Xem hết một lượt thì feed nối lượt mới thay vì dừng.
    expect(
      screen.getByRole("button", { name: "Nội dung tiếp theo" })
    ).toBeEnabled()

    // Mẹo hay sau video cuối là video của lượt mới.
    const tips = screen.getByRole("region", { name: "Mẹo hay" })
    expect(tips).toHaveTextContent("Video 1")
    fireEvent.click(screen.getByRole("link", { name: /Video 1/ }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 1" })
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe("/videos/1")
  })

  it("cuộn chuột trên trình phát chuyển sang mục sau", () => {
    renderFeed({
      pool: buildFeed(
        [],
        ["1", "2"].map((id) => video(id))
      ),
      nextCursor: null,
      signedIn: false,
    })
    fireEvent.wheel(screen.getByLabelText("Video 1"), { deltaY: 80 })
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 2" })
    ).toBeInTheDocument()
  })

  it("gần cuối danh sách thì tải thêm video theo cursor", async () => {
    let cursor: string | null = null
    server.use(
      http.get("http://localhost:3000/api/v1/short-videos", ({ request }) => {
        cursor = new URL(request.url).searchParams.get("cursor")
        return HttpResponse.json({ nextCursor: null, items: [video("9")] })
      })
    )
    renderFeed({
      pool: buildFeed([], [video("1")]),
      nextCursor: "c1",
      signedIn: false,
    })
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Nội dung tiếp theo" })
      ).toBeEnabled()
    )
    expect(cursor).toBe("c1")
    fireEvent.click(screen.getByRole("button", { name: "Nội dung tiếp theo" }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 9" })
    ).toBeInTheDocument()
  })

  it("phiên live chỉ có tóm tắt thì tải chi tiết; lỗi tải báo cho người xem", async () => {
    server.use(
      http.get("http://localhost:3000/api/v1/livestreams/5", () =>
        HttpResponse.json(
          { error: { code: "INTERNAL", message: "x" } },
          { status: 500 }
        )
      )
    )
    renderFeed({
      pool: buildFeed([summary("5")], [video("1")]),
      nextCursor: null,
      signedIn: false,
    })
    expect(screen.getByRole("status")).toHaveTextContent("Đang tải…")
    expect(
      await screen.findByText(/Không tải được buổi live/)
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Nội dung tiếp theo" }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 1" })
    ).toBeInTheDocument()
  })

  it("mục đã xem không hiện lại; xem hết thì trộn lượt mới và lưu localStorage", () => {
    localStorage.setItem("anha-feed-seen", JSON.stringify(["video-1"]))
    const first = renderFeed({
      pool: buildFeed(
        [],
        ["1", "2", "3"].map((id) => video(id))
      ),
      nextCursor: null,
      signedIn: false,
    })
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 2" })
    ).toBeInTheDocument()
    expect(readSeen("anha-feed-seen")).toEqual(new Set(["video-1", "video-2"]))
    first.unmount()

    localStorage.setItem(
      "anha-feed-seen:10",
      JSON.stringify(["video-1", "video-2"])
    )
    renderFeed({
      pool: buildFeed(
        [],
        ["1", "2"].map((id) => video(id))
      ),
      storeId: "10",
      nextCursor: null,
      signedIn: false,
    })
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 1" })
    ).toBeInTheDocument()
    expect(readSeen("anha-feed-seen:10")).toEqual(new Set(["video-1"]))
    // Tới mục cuối của lượt: lượt mới giữ mục đang xem là đã xem.
    fireEvent.click(screen.getByRole("button", { name: "Nội dung tiếp theo" }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 2" })
    ).toBeInTheDocument()
    expect(readSeen("anha-feed-seen:10")).toEqual(new Set(["video-2"]))
    fireEvent.click(screen.getByRole("button", { name: "Nội dung tiếp theo" }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 1" })
    ).toBeInTheDocument()
    // Lượt {2, 1} đã xem hết nên lượt kế tiếp bắt đầu từ video 1.
    expect(readSeen("anha-feed-seen:10")).toEqual(new Set(["video-1"]))
  })

  it("mở từ URL thì mục đó đứng đầu, sau đó tới mục chưa xem", () => {
    const pool = buildFeed(
      [],
      ["1", "2", "3"].map((id) => video(id)),
      videoItem(video("3"))
    )
    renderFeed({
      pool,
      start: pool[0],
      nextCursor: null,
      signedIn: false,
    })
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 3" })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Nội dung tiếp theo" }))
    expect(
      screen.getByRole("heading", { level: 1, name: "Video 1" })
    ).toBeInTheDocument()
  })

  it("sao chép link của mục đang xem", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    renderFeed({
      pool: buildFeed([], [video("1")]),
      nextCursor: null,
      signedIn: false,
    })
    fireEvent.click(screen.getByRole("button", { name: "Sao chép link" }))
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/videos/1`
      )
    )
  })
})
