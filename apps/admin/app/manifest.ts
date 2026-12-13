import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Anhà – Quản trị sàn",
    short_name: "Anhà Admin",
    description:
      "Quản trị sàn Anhà: tài khoản, cửa hàng, sản phẩm, hồ sơ và vận hành.",
    start_url: "/",
    display: "standalone",
    background_color: "#f9f6f2",
    theme_color: "#247456",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  }
}
