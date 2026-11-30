import { getTranslations } from "next-intl/server"

/**
 * Khung chờ chung cho các màn hình mẫu trong nhóm `(app)`. Không đặt ở
 * `[locale]/loading.tsx`: Next.js prefetch tới loading gần gốc nhất, nên một
 * khung chung ở đó sẽ che mọi khung riêng của từng trang người mua.
 */
const block = "animate-pulse rounded-md bg-[#ece5da]"

export default async function Loading() {
  const t = await getTranslations("shop.state")
  return (
    <div
      className="min-h-[60svh] bg-[#f9f6f2] py-10"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">{t("loading")}</span>
      <div className="anha-shop-width grid gap-6">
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
