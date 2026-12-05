import { applyCommentEvent } from "@shared/ui/hooks/use-live-comment-stream"
import { mergeComments } from "@shared/ui/lib/live-comments"
import { describe, expect, it } from "vitest"

import {
  commentText,
  LIVE_QUALITIES,
  liveProductHref,
  liveStoreHref,
  type LiveProduct,
} from "@/components/live/live-helpers"

const product: LiveProduct = {
  productId: "100",
  productCode: "SP000100",
  name: "Ghế gỗ sồi",
  imageUrl: null,
  minPrice: "1500000",
  status: "Hien",
}

describe("live helpers", () => {
  it("chỉ cho người xem chọn 720p hoặc 480p", () => {
    expect(LIVE_QUALITIES).toEqual([
      { value: "hd", label: "720p" },
      { value: "sd", label: "480p" },
    ])
  })

  it("dẫn tới trang sản phẩm/cửa hàng theo mã, thiếu mã thì dùng id", () => {
    expect(liveProductHref(product)).toContain("SP000100")
    expect(liveProductHref({ ...product, productCode: null })).toBe(
      "/products/100"
    )
    expect(
      liveStoreHref({
        storeId: "10",
        code: "CH0010",
        name: "Gỗ Việt",
        imageUrl: null,
      })
    ).toContain("CH0010")
    expect(
      liveStoreHref({
        storeId: "10",
        code: null,
        name: "Gỗ Việt",
        imageUrl: null,
      })
    ).toBe("/stores/10")
  })

  it("chuẩn hóa bình luận 1–200 ký tự", () => {
    expect(commentText("  Đẹp quá  ")).toBe("Đẹp quá")
    expect(commentText("   ")).toBeNull()
    expect(commentText("a".repeat(201))).toBeNull()
  })

  it("gộp bình luận mới, bỏ trùng và giới hạn số lượng", () => {
    const item = (id: string) => ({ commentId: id })
    expect(
      mergeComments([item("1"), item("2")], [item("2"), item("3")], 2)
    ).toEqual([item("2"), item("3")])
    expect(mergeComments([], [item("1")])).toEqual([item("1")])
  })

  it("áp sự kiện SSE: thêm, bỏ trùng, ẩn theo vai trò, bỏ dữ liệu sai", () => {
    const c = (id: string, hidden?: boolean) => ({
      commentId: id,
      authorName: "A***n",
      content: "Xin chào",
      createdAt: "2026-12-05T10:00:00.000Z",
      ...(hidden === undefined ? {} : { hidden }),
    })
    const list = [c("1"), c("2")]
    expect(applyCommentEvent(list, "comment", c("3"), false)).toEqual([
      ...list,
      c("3"),
    ])
    expect(applyCommentEvent(list, "comment", c("1"), false)).toEqual(list)
    // Người bán mở lại luồng: bình luận cũ được gửi lại kèm cờ ẩn.
    expect(applyCommentEvent(list, "comment", c("1", true), true)).toEqual([
      { ...c("1"), hidden: true },
      c("2"),
    ])
    expect(applyCommentEvent(list, "hide", { commentId: "1" }, false)).toEqual([
      c("2"),
    ])
    expect(applyCommentEvent(list, "hide", { commentId: "2" }, true)).toEqual([
      c("1"),
      { ...c("2"), hidden: true },
    ])
    expect(applyCommentEvent(list, "comment", { commentId: 1 }, false)).toEqual(
      list
    )
    expect(applyCommentEvent(list, "hide", null, false)).toEqual(list)
    expect(applyCommentEvent(list, "ping", {}, false)).toEqual(list)
  })
})
