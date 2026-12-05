// So khớp tên đơn vị hành chính giữa các nguồn (danh mục Cục Thống kê, dữ liệu
// sáp nhập, danh mục GHN): bỏ dấu (gộp "Hoà"/"Hòa"), đ → d, chữ thường, bỏ
// tiền tố cấp hành chính và ký tự không phải chữ/số.

const PREFIX =
  /^(thanh pho|tinh|tp|phuong|xa|thi tran|thi xa|dac khu|quan|huyen)\s+/

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

/** Khóa so khớp giữ tiền tố cấp hành chính ("phuong ba dinh"). */
export function fullNameKey(value: string) {
  return fold(value)
}

/**
 * Khóa so khớp bỏ tiền tố cấp hành chính ("ba dinh"). Số thứ tự đứng một mình
 * ("Phường 1") giữ nguyên dạng số, nên vẫn phân biệt được trong cùng một tỉnh.
 */
export function nameKey(value: string) {
  const folded = fold(value)
  return folded.replace(PREFIX, "").trim() || folded
}

/**
 * Tìm phần tử khớp tên: ưu tiên trùng cả tiền tố, sau đó trùng tên đã bỏ tiền
 * tố nhưng chỉ khi duy nhất (tránh "Phường X" lẫn "Xã X" cùng tỉnh).
 */
export function matchByName<T>(
  items: readonly T[],
  target: string,
  names: (item: T) => readonly string[]
): T | undefined {
  const full = fullNameKey(target)
  const exact = items.find((item) =>
    names(item).some((name) => fullNameKey(name) === full)
  )
  if (exact) return exact
  const key = nameKey(target)
  const loose = items.filter((item) =>
    names(item).some((name) => nameKey(name) === key)
  )
  return loose.length === 1 ? loose[0] : undefined
}
