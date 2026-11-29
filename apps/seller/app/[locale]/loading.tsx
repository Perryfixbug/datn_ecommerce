import { getTranslations } from "next-intl/server"

/**
 * Khung chờ chung cho các trang kênh người bán chưa có loading riêng: trung
 * tính, theo bảng màu Anhà.
 */
const block = "animate-pulse rounded-md bg-[#ece5da]"

export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <div
      className="min-h-[60svh] bg-[#f9f6f2] py-10"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">{t("loading")}</span>
      <div className="mx-auto grid w-[min(100%-2rem,1248px)] gap-6">
        <div className={`${block} h-9 w-64`} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className={`${block} h-28 rounded-lg`} />
          ))}
        </div>
        <div className={`${block} h-72 rounded-lg`} />
      </div>
    </div>
  )
}
