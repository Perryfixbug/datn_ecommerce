// Đường dẫn công khai của kênh người mua: không đưa id nội bộ lên URL. Sản
// phẩm/cửa hàng dùng "slug từ tên + mã nghiệp vụ" (`ten-san-pham-SPABC123`),
// server tra theo mã ở cuối; đơn và hồ sơ hỗ trợ dùng thẳng mã. Mã nghiệp vụ
// chỉ gồm chữ hoa và số (migration 20261201000000_public_codes) nên tách được
// ở dấu "-" cuối cùng. Dùng chung cho storefront và seller.

const CODE = /^[A-Za-z0-9]{1,20}$/

/** Chuỗi tiếng Việt → slug ASCII thường, nối bằng "-" (rỗng nếu không còn chữ). */
export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "")
}

/** `slug-CODE`; tên không còn ký tự hợp lệ thì chỉ dùng mã. */
export function codeRef(name: string, code: string) {
  const slug = slugify(name)
  return slug ? `${slug}-${code}` : code
}

/**
 * Tách mã từ tham số route `slug-CODE` (hoặc chỉ `CODE`). Trả mã viết hoa, hoặc
 * null khi đoạn cuối không phải mã hợp lệ.
 */
export function parseCodeRef(ref: string) {
  const decoded = safeDecode(ref)
  const code = decoded.slice(decoded.lastIndexOf("-") + 1)
  return CODE.test(code) ? code.toUpperCase() : null
}

/** Tham số route có phải id số kiểu cũ (để chuyển hướng về URL mới). */
export function isLegacyId(ref: string) {
  return /^[1-9][0-9]{0,18}$/.test(ref)
}

export function productPath(product: { name: string; code: string }) {
  return `/products/${codeRef(product.name, product.code)}`
}

export function storePath(store: { name: string; code: string }) {
  return `/stores/${codeRef(store.name, store.code)}`
}

/** Chi tiết đơn shop theo mã đơn shop (DS…). */
export function orderPath(storeOrderCode: string) {
  return `/orders/${encodeURIComponent(storeOrderCode)}`
}

/** Chi tiết hồ sơ hỗ trợ theo mã (BC…, TC…, hoặc `<mã đơn>-<n>` với khiếu nại). */
export function casePath(caseCode: string) {
  return `/support/${encodeURIComponent(caseCode)}`
}

/**
 * Slug của danh mục theo đường dẫn tên từ gốc, nối bằng "."; ví dụ
 * `phong-khach.sofa`. Danh mục là duy nhất theo (cha, tên) nên chuỗi này đủ
 * phân biệt mà không cần id.
 */
export function categorySlugPath(names: readonly string[]) {
  return names.map(slugify).filter(Boolean).join(".")
}

/** Danh mục dạng phẳng có parentId → map slug-path → id (và ngược lại). */
export function categorySlugIndex<
  T extends { categoryId: string; parentId: string | null; name: string },
>(items: readonly T[]) {
  const byId = new Map(items.map((item) => [item.categoryId, item]))
  const pathOf = (item: T) => {
    const names: string[] = []
    let current: T | undefined = item
    // Chặn vòng lặp khi dữ liệu cha-con lỗi.
    for (let depth = 0; current && depth < 10; depth += 1) {
      names.unshift(current.name)
      current = current.parentId ? byId.get(current.parentId) : undefined
    }
    return categorySlugPath(names)
  }
  const slugById = new Map<string, string>()
  const idBySlug = new Map<string, string>()
  for (const item of items) {
    const slug = pathOf(item)
    slugById.set(item.categoryId, slug)
    if (!idBySlug.has(slug)) idBySlug.set(slug, item.categoryId)
  }
  return { slugById, idBySlug }
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
