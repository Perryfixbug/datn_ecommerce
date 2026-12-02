import { describe, expect, it } from "vitest"

import {
  passwordFormSchema,
  storeInfoChangeFormSchema,
  storeInfoFormSchema,
  toDeviceAppearance,
  toDeviceDraft,
  toStoreInfoChangeRequest,
  toStoreUpdateRequest,
  type DeviceDraft,
} from "@/components/seller/seller-forms"

describe("form thông tin cửa hàng", () => {
  it("kiểm tra URL ảnh và không còn trường tên", () => {
    const badUrl = storeInfoFormSchema.safeParse({
      description: "",
      imageUrl: "http://a.vn/x.png",
    })
    expect(badUrl.success).toBe(false)
    expect(badUrl.error?.issues[0]?.message).toBe("url")
    const ok = storeInfoFormSchema.safeParse({
      name: "Gỗ Việt",
      description: "",
      imageUrl: "https://cdn.anha.vn/a.png",
    })
    expect(ok.success).toBe(true)
    expect(ok.data).not.toHaveProperty("name")
  })

  it("gửi null khi xóa mô tả hoặc ảnh", () => {
    expect(
      toStoreUpdateRequest({
        description: "  ",
        imageUrl: "",
      })
    ).toEqual({ description: null, imageUrl: null })
  })
})

describe("form yêu cầu đổi thông tin cửa hàng", () => {
  const initial = {
    name: "Gỗ Việt",
    phone: "0901234567",
    provinceCode: "01",
    wardCode: "00004",
    detail: "12 Kim Mã",
  }

  it("kiểm tra số điện thoại và trường bắt buộc", () => {
    const result = storeInfoChangeFormSchema.safeParse({
      ...initial,
      phone: "123",
      wardCode: "",
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "phone",
      "required",
    ])
  })

  it("chỉ gửi trường đã đổi, địa chỉ gửi đủ ba phần", () => {
    expect(toStoreInfoChangeRequest({ ...initial }, initial)).toBeNull()
    expect(
      toStoreInfoChangeRequest({ ...initial, name: " Gỗ Mới " }, initial)
    ).toEqual({ name: "Gỗ Mới" })
    expect(
      toStoreInfoChangeRequest(
        { ...initial, phone: "0912345678", detail: " 5 Láng Hạ " },
        initial
      )
    ).toEqual({
      phone: "0912345678",
      address: { provinceCode: "01", wardCode: "00004", detail: "5 Láng Hạ" },
    })
  })
})

describe("form đổi mật khẩu", () => {
  it("báo lỗi khi xác nhận không khớp", () => {
    const result = passwordFormSchema.safeParse({
      currentPassword: "cu",
      newPassword: "matkhaumoi",
      confirmPassword: "khac12345",
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe("mismatch")
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"])
  })

  it("yêu cầu mật khẩu mới tối thiểu 8 ký tự", () => {
    const result = passwordFormSchema.safeParse({
      currentPassword: "cu",
      newPassword: "ngan",
      confirmPassword: "ngan",
    })
    expect(result.error?.issues[0]?.message).toBe("passwordMin")
  })
})

describe("bản nháp giao diện cửa hàng", () => {
  const draft: DeviceDraft = {
    coverTemplate: "wide",
    coverImageUrl: "",
    showBanner: true,
    bannerUrls: ["https://cdn.anha.vn/1.jpg", " /uploads/2.jpg ", ""],
    showFeatured: false,
    featuredProductIds: ["7"],
  }

  it("chuyển dữ liệu máy chủ thành bản nháp", () => {
    expect(
      toDeviceDraft({
        coverTemplate: "khac",
        coverImageUrl: null,
        bannerUrls: [],
        featuredProductIds: ["1"],
      })
    ).toEqual({
      coverTemplate: "minimal",
      coverImageUrl: "",
      showBanner: false,
      bannerUrls: [],
      showFeatured: true,
      featuredProductIds: ["1"],
    })
  })

  it("khối bị tắt gửi danh sách rỗng, ảnh rỗng gửi null", () => {
    expect(toDeviceAppearance(draft)).toEqual({
      ok: true,
      value: {
        coverTemplate: "wide",
        coverImageUrl: null,
        bannerUrls: ["https://cdn.anha.vn/1.jpg", "/uploads/2.jpg"],
        featuredProductIds: [],
      },
    })
  })

  it("báo lỗi URL và số lượng banner", () => {
    expect(
      toDeviceAppearance({ ...draft, coverImageUrl: "ftp://x" })
    ).toMatchObject({ ok: false, field: "coverImageUrl", error: "url" })
    expect(
      toDeviceAppearance({ ...draft, bannerUrls: ["khong-phai-url"] })
    ).toMatchObject({ ok: false, field: "bannerUrls", error: "url" })
    expect(
      toDeviceAppearance({
        ...draft,
        bannerUrls: Array.from({ length: 11 }, (_, i) => `/b/${i}`),
      })
    ).toMatchObject({ ok: false, field: "bannerUrls", error: "tooMany" })
  })
})
