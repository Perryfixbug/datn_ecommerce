import { BadRequestException, NotFoundException } from "@nestjs/common"
import { administrativeUnits } from "./administrative-units.js"

const byCode = new Map(
  administrativeUnits.map((province) => [province.code, province])
)
const byName = new Map(
  administrativeUnits.map((province) => [province.name, province])
)

export function provinces() {
  return administrativeUnits.map(({ code, name }) => ({ code, name }))
}

export function wards(provinceCode: string) {
  const province = byCode.get(provinceCode)
  if (!province)
    throw new NotFoundException({
      code: "NOT_FOUND",
      message: "Không tìm thấy tỉnh/thành phố",
    })
  return province.wards.map(([code, name]) => ({ code, name }))
}

export function resolveLocation(provinceCode: string, wardCode: string) {
  const province = byCode.get(provinceCode)
  const ward = province?.wards.find(([code]) => code === wardCode)
  if (!province || !ward)
    throw new BadRequestException({
      code: "INVALID_ADDRESS_LOCATION",
      message: "Hãy chọn xã, phường hoặc đặc khu thuộc tỉnh/thành phố đã chọn",
    })
  return { tinh: province.name, xa: ward[1] }
}

export function addressCodes(provinceName: string, wardName: string) {
  const province = byName.get(provinceName)
  const ward = province?.wards.find(([, name]) => name === wardName)
  return { provinceCode: province?.code, wardCode: ward?.[0] }
}

/** Mã tỉnh trong danh mục 34 đơn vị theo tên tỉnh đã lưu; null khi tên ngoài danh mục (R-02). */
export function provinceCode(provinceName: string) {
  return byName.get(provinceName.trim())?.code ?? null
}
