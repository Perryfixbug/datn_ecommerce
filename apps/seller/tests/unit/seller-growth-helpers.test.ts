import { describe, expect, it } from "vitest"

import {
  axisLabelIndexes,
  barPercent,
  buildVideoInput,
  buildVoucherInput,
  canEndVoucher,
  compactVnd,
  currentCursor,
  emptyVideoForm,
  emptyVoucherForm,
  exportFileName,
  formatRatio,
  formatVnd,
  isDateString,
  isNotImplemented,
  isPreviewableUrl,
  localDateTimeToIso,
  nextDate,
  niceMax,
  normalizeAmount,
  orderStatusTone,
  parsePeriodSelection,
  peakIndex,
  percentChange,
  periodParams,
  periodSearch,
  popCursor,
  pushCursor,
  ratioChange,
  todoLink,
  toLocalDateTime,
  transactionStatusTone,
  trendOf,
  videoFormFrom,
  vietnamToday,
  voucherStatusTone,
  withStore,
  type VoucherFormState,
} from "@/components/seller-growth/growth-helpers"

const params = (record: Record<string, string>) => (name: string) =>
  record[name] ?? null

describe("kỳ thống kê", () => {
  it("mặc định 30 ngày khi thiếu hoặc sai period", () => {
    expect(parsePeriodSelection(params({}))).toEqual({ key: "last30Days" })
    expect(parsePeriodSelection(params({ period: "year" }))).toEqual({
      key: "last30Days",
    })
    expect(parsePeriodSelection(params({ period: "today" }))).toEqual({
      key: "today",
    })
  })

  it("chỉ giữ ngày hợp lệ cho khoảng tùy chọn", () => {
    expect(
      parsePeriodSelection(
        params({ period: "custom", from: "2026-11-01", to: "2026-02-30" })
      )
    ).toEqual({ key: "custom", from: "2026-11-01" })
    expect(isDateString("2026-02-28")).toBe(true)
    expect(isDateString("2026-2-28")).toBe(false)
    expect(isDateString(undefined)).toBe(false)
  })

  it("không ghi kỳ mặc định lên URL", () => {
    expect(periodSearch({ key: "last30Days" })).toEqual({})
    expect(periodSearch({ key: "last7Days" })).toEqual({ period: "last7Days" })
    expect(
      periodSearch({ key: "custom", from: "2026-11-01", to: "2026-11-05" })
    ).toEqual({ period: "custom", from: "2026-11-01", to: "2026-11-05" })
    expect(periodSearch({ key: "custom" })).toEqual({ period: "custom" })
  })

  it("tính tham số API theo giờ Việt Nam và không vượt hiện tại", () => {
    const now = new Date("2026-11-29T05:00:00Z") // 12:00 giờ Việt Nam
    expect(periodParams({ key: "today" }, now)).toEqual({ period: "today" })
    expect(
      periodParams({ key: "custom", from: "2026-11-01", to: "2026-11-05" }, now)
    ).toEqual({
      from: "2026-11-01T00:00:00+07:00",
      to: "2026-11-06T00:00:00+07:00",
    })
    expect(
      periodParams({ key: "custom", from: "2026-11-20", to: "2026-11-29" }, now)
    ).toEqual({
      from: "2026-11-20T00:00:00+07:00",
      to: "2026-11-29T05:00:00.000Z",
    })
  })

  it("trả undefined khi khoảng tùy chọn chưa đủ hoặc ngược", () => {
    const now = new Date("2026-11-29T05:00:00Z")
    expect(periodParams({ key: "custom" }, now)).toBeUndefined()
    expect(
      periodParams({ key: "custom", from: "2026-11-10", to: "2026-11-01" }, now)
    ).toBeUndefined()
    expect(
      periodParams({ key: "custom", from: "2026-12-01", to: "2026-12-02" }, now)
    ).toBeUndefined()
  })

  it("tính ngày kế tiếp và ngày hiện tại theo Asia/Ho_Chi_Minh", () => {
    expect(nextDate("2026-12-31")).toBe("2027-01-01")
    expect(vietnamToday(new Date("2026-11-29T18:00:00Z"))).toBe("2026-11-30")
  })
})

describe("so sánh kỳ trước và định dạng", () => {
  it("tính phần trăm thay đổi, kỳ trước bằng 0 thì không so được", () => {
    expect(percentChange("110", "100")).toBeCloseTo(0.1)
    expect(percentChange(50, 100)).toBeCloseTo(-0.5)
    expect(percentChange(0, 0)).toBe(0)
    expect(percentChange(5, 0)).toBeNull()
    expect(percentChange("abc", 1)).toBeNull()
  })

  it("tính chênh lệch tỷ lệ và xu hướng", () => {
    expect(ratioChange(0.018, 0.022)).toBeCloseTo(-0.004)
    expect(ratioChange(null, 0.1)).toBeNull()
    expect(trendOf(0.2)).toBe("up")
    expect(trendOf(-1)).toBe("down")
    expect(trendOf(0)).toBe("flat")
    expect(trendOf(null)).toBeNull()
  })

  it("định dạng tiền, tỷ lệ và số gọn", () => {
    expect(formatVnd("98420000")).toMatch(/98\.420\.000/)
    expect(formatVnd("-172500")).toMatch(/-172\.500/)
    expect(formatVnd("1.5")).toBe("—")
    expect(formatVnd(null)).toBe("—")
    expect(formatRatio(null)).toBe("—")
    expect(formatRatio(0.018)).toMatch(/1,8/)
    expect(compactVnd(5_300_000)).toBe("5,3tr")
    expect(compactVnd(2_000_000_000)).toBe("2tỷ")
    expect(compactVnd(350_000)).toBe("350k")
    expect(compactVnd(12)).toBe("12")
  })
})

describe("biểu đồ tăng trưởng", () => {
  it("làm tròn trần trục theo bậc 1/2/5", () => {
    expect(niceMax(0)).toBe(1)
    expect(niceMax(4_300_000)).toBe(5_000_000)
    expect(niceMax(1_000)).toBe(1_000)
    expect(niceMax(1_500)).toBe(2_000)
    expect(niceMax(7)).toBe(10)
  })

  it("tính chiều cao cột, giá trị âm về 0", () => {
    expect(barPercent(50, 200)).toBe(25)
    expect(barPercent(-10, 200)).toBe(0)
    expect(barPercent(10, 0)).toBe(0)
    expect(barPercent(300, 200)).toBe(100)
  })

  it("chọn nhãn trục trải đều và điểm cao nhất", () => {
    expect(axisLabelIndexes(3)).toEqual([0, 1, 2])
    expect(axisLabelIndexes(30, 5)).toEqual([0, 7, 15, 22, 29])
    expect(axisLabelIndexes(0)).toEqual([])
    expect(peakIndex([1, 5, 5, 2])).toBe(1)
    expect(peakIndex([])).toBe(-1)
  })
})

describe("trạng thái và liên kết", () => {
  it("ánh xạ màu trạng thái", () => {
    expect(voucherStatusTone("DangDienRa")).toBe("green")
    expect(voucherStatusTone("SapDienRa")).toBe("amber")
    expect(orderStatusTone("DaHuy")).toBe("red")
    expect(transactionStatusTone("ThatBai")).toBe("red")
  })

  it("chỉ kết thúc được voucher sắp/đang diễn ra", () => {
    expect(canEndVoucher("SapDienRa")).toBe(true)
    expect(canEndVoucher("DangDienRa")).toBe(true)
    expect(canEndVoucher("HetLuot")).toBe(false)
    expect(canEndVoucher("DaKetThuc")).toBe(false)
  })

  it("liên kết việc cần làm giữ cửa hàng đang chọn", () => {
    const link = todoLink("pendingConfirmation")
    expect(link && withStore(link, "7")).toEqual({
      pathname: "/orders",
      query: { status: "ChoXacNhan", store: "7" },
    })
    expect(withStore({ pathname: "/returns" })).toEqual({
      pathname: "/returns",
    })
    expect(todoLink("pendingReturns")).toEqual({ pathname: "/returns" })
    expect(todoLink("unreadConversations")).toBeUndefined()
  })

  it("đặt tên file xuất và nhận diện 501", () => {
    const now = new Date("2026-11-29T05:00:00Z")
    expect(exportFileName("7", { key: "last30Days" }, now)).toBe(
      "bao-cao-cua-hang-7-last30Days-2026-11-29.xlsx"
    )
    expect(
      exportFileName(
        "7",
        { key: "custom", from: "2026-11-01", to: "2026-11-05" },
        now
      )
    ).toBe("bao-cao-cua-hang-7-2026-11-01_2026-11-05-2026-11-29.xlsx")
    expect(isNotImplemented({ response: { status: 501 } })).toBe(true)
    expect(isNotImplemented({ response: { status: 404 } })).toBe(false)
  })

  it("quản lý ngăn xếp cursor", () => {
    const stack = pushCursor([], "a")
    expect(pushCursor(stack, null)).toEqual(["a"])
    expect(currentCursor(pushCursor(stack, "b"))).toBe("b")
    expect(popCursor(["a", "b"])).toEqual(["a"])
    expect(currentCursor([])).toBeUndefined()
  })
})

describe("form voucher", () => {
  const valid: VoucherFormState = {
    name: "Giảm cuối tuần",
    code: " sale10 ",
    discountType: "PhanTram",
    discountValue: "10",
    maxDiscount: "50.000",
    minOrderValue: "200.000",
    usageLimit: "100",
    startsAt: "2026-12-01T08:00",
    endsAt: "2026-12-07T23:59",
  }

  it("tạo payload hợp lệ theo giờ Việt Nam", () => {
    expect(buildVoucherInput(valid)).toEqual({
      errors: {},
      data: {
        name: "Giảm cuối tuần",
        code: "SALE10",
        discountType: "PhanTram",
        discountValue: "10",
        maxDiscount: "50000",
        minOrderValue: "200000",
        usageLimit: 100,
        startsAt: "2026-12-01T08:00:00+07:00",
        endsAt: "2026-12-07T23:59:00+07:00",
      },
    })
  })

  it("voucher số tiền bỏ trần giảm", () => {
    const result = buildVoucherInput({
      ...valid,
      discountType: "SoTien",
      discountValue: "30000",
    })
    expect(result.data?.maxDiscount).toBeNull()
  })

  it("báo lỗi quy tắc giao diện", () => {
    const result = buildVoucherInput({
      ...valid,
      name: " ",
      code: "ab",
      discountValue: "150",
      maxDiscount: "",
      usageLimit: "1.5",
      endsAt: "2026-11-30T08:00",
    })
    expect(result.data).toBeUndefined()
    expect(result.errors).toEqual({
      name: "required",
      code: "codeFormat",
      discountValue: "percentRange",
      maxDiscount: "maxDiscountRequired",
      usageLimit: "invalid",
      endsAt: "endBeforeStart",
    })
  })

  it("dựa vào schema sinh tự động cho ràng buộc còn lại", () => {
    const result = buildVoucherInput({
      ...valid,
      usageLimit: "",
      startsAt: "",
      endsAt: "bad",
      minOrderValue: "-5",
    })
    expect(result.errors).toMatchObject({
      usageLimit: "required",
      startsAt: "required",
      endsAt: "invalid",
      minOrderValue: "invalid",
    })
  })

  it("chuẩn hóa tiền và thời điểm", () => {
    expect(normalizeAmount("1.200.000 ")).toBe("1200000")
    expect(localDateTimeToIso("2026-12-01T08:00")).toBe(
      "2026-12-01T08:00:00+07:00"
    )
    expect(localDateTimeToIso("2026-12-01")).toBeUndefined()
    expect(toLocalDateTime(new Date("2026-11-29T05:30:00Z"))).toBe(
      "2026-11-29T12:30"
    )
    const form = emptyVoucherForm(new Date("2026-11-29T05:30:00Z"))
    expect(form.startsAt).toBe("2026-11-29T13:00")
    expect(form.endsAt).toBe("2026-12-06T13:00")
  })
})

describe("form video ngắn", () => {
  it("tạo payload, caption rỗng thành null và bỏ trùng sản phẩm", () => {
    const result = buildVideoInput({
      title: " Sofa mới ",
      caption: "  ",
      videoUrl: "https://cdn.example.com/v.mp4",
      coverImageUrl: "/images/cover.jpg",
      productIds: ["1", "2", "1"],
    })
    expect(result).toEqual({
      errors: {},
      data: {
        title: "Sofa mới",
        caption: null,
        videoUrl: "https://cdn.example.com/v.mp4",
        coverImageUrl: "/images/cover.jpg",
        productIds: ["1", "2"],
      },
    })
  })

  it("báo lỗi URL, bắt buộc và quá 6 sản phẩm", () => {
    const result = buildVideoInput({
      ...emptyVideoForm(),
      videoUrl: "http://insecure.example.com/v.mp4",
      coverImageUrl: "//evil.example.com/a.jpg",
      productIds: ["1", "2", "3", "4", "5", "6", "7"],
    })
    expect(result.data).toBeUndefined()
    expect(result.errors).toEqual({
      title: "required",
      videoUrl: "urlFormat",
      coverImageUrl: "urlFormat",
      productIds: "tooMany",
    })
    expect(
      buildVideoInput({
        ...emptyVideoForm(),
        title: "x".repeat(151),
        caption: "y".repeat(2001),
      }).errors
    ).toMatchObject({ title: "tooLong", caption: "tooLong" })
  })

  it("ảnh bìa tùy chọn: để trống gửi null", () => {
    const result = buildVideoInput({
      ...emptyVideoForm(),
      title: "Ghế",
      videoUrl: "https://res.cloudinary.com/demo/video/upload/v1/a.mp4",
      coverImageUrl: "  ",
    })
    expect(result).toEqual({
      errors: {},
      data: {
        title: "Ghế",
        caption: null,
        videoUrl: "https://res.cloudinary.com/demo/video/upload/v1/a.mp4",
        coverImageUrl: null,
        productIds: [],
      },
    })
  })

  it("dựng form từ video và kiểm tra URL xem trước", () => {
    expect(
      videoFormFrom({
        videoId: "9",
        title: "Bàn",
        caption: null,
        videoUrl: "https://a.example/v.mp4",
        coverImageUrl: "https://a.example/c.jpg",
        products: [
          { productId: "3", name: "Bàn", imageUrl: null, status: "Hien" },
        ],
        createdAt: "2026-11-01T00:00:00Z",
        updatedAt: "2026-11-01T00:00:00Z",
      })
    ).toEqual({
      title: "Bàn",
      caption: "",
      videoUrl: "https://a.example/v.mp4",
      coverImageUrl: "https://a.example/c.jpg",
      productIds: ["3"],
    })
    expect(isPreviewableUrl("https://a.example/c.jpg")).toBe(true)
    expect(isPreviewableUrl("javascript:alert(1)")).toBe(false)
  })
})
