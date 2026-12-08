import type { z } from "zod"

import { VIETNAM_TIMEZONE } from "../../common/api-value.js"

/** Ngày sinh sớm nhất được nhận (YYYY-MM-DD). */
export const BIRTH_DATE_MIN = "1900-01-01"

type Gender = "Nam" | "Nu" | "Khac"

/** Ngày hiện tại theo giờ Việt Nam dạng YYYY-MM-DD. */
export function vietnamToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: VIETNAM_TIMEZONE,
  }).format(now)
}

/**
 * Bổ sung ràng buộc liên ngày cho body sửa hồ sơ: ngày sinh phải trước hôm nay
 * (giờ Việt Nam) và không trước 1900-01-01. Định dạng YYYY-MM-DD đã do schema
 * sinh từ TypeSpec kiểm tra.
 */
export function withBirthDateRule<
  T extends z.ZodType<{ birthDate?: string | null }>,
>(schema: T) {
  return schema.superRefine((value, ctx) => {
    const date = value.birthDate
    if (!date) return
    if (date < BIRTH_DATE_MIN || date >= vietnamToday())
      ctx.addIssue({
        code: "custom",
        path: ["birthDate"],
        message: "Ngày sinh phải trước ngày hiện tại",
      })
  })
}

/** Dữ liệu ghi DB cho ngày sinh/giới tính; trường không gửi giữ nguyên. */
export function profileFieldsData(input: {
  birthDate?: string | null
  gender?: Gender | null
}) {
  return {
    ...(input.birthDate !== undefined && {
      ngaySinh: input.birthDate
        ? new Date(`${input.birthDate}T00:00:00Z`)
        : null,
    }),
    ...(input.gender !== undefined && { gioiTinh: input.gender }),
  }
}

/** Đổi cột DB sang trường API. */
export function profileFieldsView(row: {
  ngaySinh: Date | null
  gioiTinh: string | null
}) {
  return {
    birthDate: row.ngaySinh ? row.ngaySinh.toISOString().slice(0, 10) : null,
    gender: (row.gioiTinh as Gender | null) ?? null,
  }
}
