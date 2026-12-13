import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Anhà – Mua sắm nội thất",
    short_name: "Anhà",
    description:
      "Sàn mua sắm nội thất, chăn ga gối và đồ lưu trữ cho ngôi nhà Việt.",
    start_url: "/",
    display: "standalone",
    background_color: "#f9f6f2",
    theme_color: "#247456",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  }
}
