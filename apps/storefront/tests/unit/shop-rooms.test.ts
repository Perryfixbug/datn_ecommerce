import { describe, expect, it } from "vitest"

import { roomQuery, shopRooms } from "@/components/shop/shop-rooms"

describe("liên kết phòng ở trang chủ", () => {
  const ids = new Map([
    ["phong-khach", "1"],
    ["phong-ngu", "2"],
  ])

  it("lọc đúng danh mục của phòng thay vì tìm theo từ khóa", () => {
    expect(roomQuery(shopRooms[0], "Phòng khách", ids)).toEqual({
      "danh-muc": "phong-khach",
    })
  })

  it("sàn chưa có danh mục của phòng thì tìm theo tên phòng", () => {
    const kitchen = shopRooms.find((room) => room.key === "kitchen")!
    expect(roomQuery(kitchen, "Phòng bếp", ids)).toEqual({ q: "Phòng bếp" })
    expect(roomQuery(shopRooms[0], "Living room", new Map())).toEqual({
      q: "Living room",
    })
  })
})
