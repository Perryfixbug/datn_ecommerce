import { describe, expect, it } from "vitest"

import {
  canSubmitVerification,
  countStoresByStatus,
  filterStores,
  getSellerErrorInfo,
  parseStoreId,
  parseUrlLines,
  resolveCurrentStore,
  sellerHref,
  storeStatusTone,
  switchStorePath,
  toggleLimited,
  verificationTone,
  type SellerAccountStoreSummary,
} from "@/components/seller/seller-helpers"

const stores: SellerAccountStoreSummary[] = [
  {
    storeId: "1",
    name: "Nội thất Gỗ Việt",
    code: "SH0001284",
    province: "Hà Nội",
    status: "HoatDong",
    verificationStatus: "DaXacMinh",
  },
  {
    storeId: "2",
    name: "Mây Tre Làng",
    code: null,
    province: "Đà Nẵng",
    status: "TamDong",
    verificationStatus: "TuChoi",
  },
  {
    storeId: "3",
    name: "Gốm Bát Tràng",
    code: "SH0002530",
    province: "Hà Nội",
    status: "BiKhoa",
    verificationStatus: "ChoDuyet",
  },
]

describe("parseStoreId và sellerHref", () => {
  it("chỉ nhận ID thập phân dương", () => {
    expect(parseStoreId("12")).toBe("12")
    expect(parseStoreId("0")).toBeUndefined()
    expect(parseStoreId("abc")).toBeUndefined()
    expect(parseStoreId(null)).toBeUndefined()
    expect(parseStoreId(undefined)).toBeUndefined()
  })

  it("giữ ?store khi có cửa hàng", () => {
    expect(sellerHref("/orders", "5")).toEqual({
      pathname: "/orders",
      query: { store: "5" },
    })
    expect(sellerHref("/wallet")).toEqual({ pathname: "/wallet" })
  })

  it("rút gọn đường dẫn khi đổi cửa hàng", () => {
    expect(switchStorePath("/products/12/edit")).toBe("/products")
    expect(switchStorePath("/")).toBe("/")
    expect(switchStorePath("/khac/9")).toBe("/khac")
  })
})

describe("resolveCurrentStore", () => {
  it("ưu tiên cửa hàng theo query, nếu không lấy cửa hàng đầu", () => {
    expect(resolveCurrentStore(stores, "2")?.name).toBe("Mây Tre Làng")
    expect(resolveCurrentStore(stores, "99")?.storeId).toBe("1")
    expect(resolveCurrentStore([], "1")).toBeUndefined()
  })
})

describe("trạng thái cửa hàng", () => {
  it("ánh xạ màu đủ mọi giá trị", () => {
    expect(storeStatusTone("HoatDong")).toBe("green")
    expect(storeStatusTone("TamDong")).toBe("amber")
    expect(storeStatusTone("BiKhoa")).toBe("red")
    expect(verificationTone("ChuaNop")).toBe("neutral")
    expect(verificationTone("ChoDuyet")).toBe("amber")
    expect(verificationTone("DaXacMinh")).toBe("green")
    expect(verificationTone("TuChoi")).toBe("red")
  })

  it("chỉ cho gửi hồ sơ khi chưa nộp hoặc bị từ chối", () => {
    expect(canSubmitVerification("ChuaNop")).toBe(true)
    expect(canSubmitVerification("TuChoi")).toBe(true)
    expect(canSubmitVerification("ChoDuyet")).toBe(false)
    expect(canSubmitVerification("DaXacMinh")).toBe(false)
  })

  it("đếm và lọc theo trạng thái, tên hoặc mã", () => {
    expect(countStoresByStatus(stores)).toEqual({
      all: 3,
      HoatDong: 1,
      TamDong: 1,
      BiKhoa: 1,
    })
    expect(filterStores(stores, "TamDong", "")).toHaveLength(1)
    expect(filterStores(stores, "all", "gốm")[0]?.storeId).toBe("3")
    expect(filterStores(stores, "all", "sh0001")[0]?.storeId).toBe("1")
    expect(filterStores(stores, "HoatDong", "mây")).toHaveLength(0)
  })
})

describe("getSellerErrorInfo", () => {
  it("phân loại lỗi theo mã HTTP và đọc lỗi field", () => {
    const info = getSellerErrorInfo({
      response: {
        status: 422,
        data: {
          error: {
            code: "VALIDATION",
            message: "Dữ liệu không hợp lệ",
            details: [
              { field: "body.name", code: "x", message: "Tên quá dài" },
              { code: "y", message: "bỏ qua" },
            ],
          },
        },
      },
    })
    expect(info).toEqual({
      kind: "generic",
      status: 422,
      message: "Dữ liệu không hợp lệ",
      fieldErrors: { name: "Tên quá dài" },
    })
    expect(getSellerErrorInfo({ response: { status: 404 } }).kind).toBe(
      "notOpen"
    )
    expect(getSellerErrorInfo({ response: { status: 403 } }).kind).toBe(
      "forbidden"
    )
    expect(getSellerErrorInfo(new Error("offline")).kind).toBe("network")
    expect(getSellerErrorInfo(null).fieldErrors).toEqual({})
  })
})

describe("parseUrlLines và toggleLimited", () => {
  it("bỏ dòng trống và khoảng trắng", () => {
    expect(parseUrlLines(" https://a.vn/1 \n\r\n/b\n")).toEqual([
      "https://a.vn/1",
      "/b",
    ])
  })

  it("bật/tắt ID trong giới hạn", () => {
    expect(toggleLimited(["1"], "1", 2)).toEqual([])
    expect(toggleLimited(["1"], "2", 2)).toEqual(["1", "2"])
    expect(toggleLimited(["1", "2"], "3", 2)).toEqual(["1", "2"])
  })
})
