import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Anhà – Kênh Người Bán",
    short_name: "Anhà Seller",
    description: "Kênh quản lý cửa hàng của người bán trên Anhà.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#247456",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  }
}
