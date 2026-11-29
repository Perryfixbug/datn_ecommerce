// Danh sách phòng dùng cho menu danh mục, khối nổi bật và dải khám phá.
// Ảnh tròn tại `public/anha-<image>.png` (dải khám phá, menu); khối nổi bật
// dùng ảnh chữ nhật `public/anha-feature-<room>.jpg`.
export const shopRooms = [
  { key: "living", image: "/anha-living.png" },
  { key: "bedroom", image: "/anha-bedroom.png" },
  { key: "dining", image: "/anha-dining.png" },
  { key: "office", image: "/anha-office.png" },
  { key: "kitchen", image: "/anha-kitchen.png" },
] as const
