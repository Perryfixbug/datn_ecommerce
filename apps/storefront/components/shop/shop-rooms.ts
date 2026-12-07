import { categoryQuery } from "./shop-search-params"

// Danh sách phòng dùng cho menu danh mục, khối nổi bật và dải khám phá.
// Ảnh tròn tại `public/anha-<image>.png` (dải khám phá, menu); khối nổi bật
// dùng ảnh chữ nhật `public/anha-feature-<room>.jpg`. `category` là slug danh
// mục sàn gốc của phòng (theo tên tiếng Việt, không đổi theo ngôn ngữ).
export const shopRooms = [
  { key: "living", image: "/anha-living.png", category: "phong-khach" },
  { key: "bedroom", image: "/anha-bedroom.png", category: "phong-ngu" },
  { key: "dining", image: "/anha-dining.png", category: "phong-an" },
  { key: "office", image: "/anha-office.png", category: "phong-lam-viec" },
  { key: "kitchen", image: "/anha-kitchen.png", category: "phong-bep" },
] as const

/**
 * Query trang tìm kiếm của một phòng: lọc đúng danh mục khi sàn có danh mục
 * đó; chưa có (hoặc không tải được danh mục) thì tìm theo tên phòng.
 */
export function roomQuery(
  room: { category: string },
  label: string,
  idBySlug: ReadonlyMap<string, string>
): Record<string, string> {
  return idBySlug.has(room.category)
    ? categoryQuery(room.category)
    : { q: label }
}
