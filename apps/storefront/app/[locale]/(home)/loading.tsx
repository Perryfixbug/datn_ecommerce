import { getTranslations } from "next-intl/server"

/**
 * Khung chờ của trang chủ khi dữ liệu đang stream từ server: giữ đúng bố cục
 * Figma (đầu trang, banner, dải tiện ích, danh mục nổi bật, lưới sản phẩm) để
 * trang không bị nhảy khi nội dung thật thay vào.
 */
const block = "animate-pulse rounded-md bg-[#ece5da]"

function ProductCardSkeleton() {
  return (
    <li className="flex flex-col overflow-hidden rounded-lg bg-[#f3efe9]">
      <div className="aspect-square animate-pulse bg-[#ece5da]" />
      <div className="grid gap-2 p-3">
        <div className={`${block} h-4 w-3/4`} />
        <div className={`${block} h-3 w-1/2`} />
        <div className={`${block} h-4 w-1/3`} />
      </div>
    </li>
  )
}

export default async function HomeLoading() {
  const t = await getTranslations("shop.state")
  return (
    <div className="min-h-svh bg-[#f9f6f2]" aria-busy="true" aria-live="polite">
      <span className="sr-only">{t("loading")}</span>

      <div className="bg-[#fcf3e8]">
        <div className="anha-shop-width flex items-center gap-8 py-4 lg:min-h-28">
          <div className={`${block} h-7 w-20`} />
          <div className="hidden items-center gap-8 md:flex">
            <div className={`${block} h-4 w-32`} />
            <div className={`${block} h-4 w-28`} />
            <div className={`${block} h-4 w-24`} />
          </div>
          <div
            className={`${block} ml-auto h-11 w-full max-w-md rounded-full`}
          />
          <div className="hidden gap-3 sm:flex">
            <div className={`${block} size-9 rounded-full`} />
            <div className={`${block} size-9 rounded-full`} />
          </div>
        </div>
      </div>

      <div className="aspect-[1440/408] max-h-[520px] min-h-[190px] w-full animate-pulse bg-[#ece5da]" />

      <div className="anha-shop-width mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center gap-3">
            <div className={`${block} size-6 shrink-0`} />
            <div className="grid flex-1 gap-1.5">
              <div className={`${block} h-3.5 w-3/4`} />
              <div className={`${block} h-3 w-full`} />
            </div>
          </div>
        ))}
      </div>

      <div className="anha-shop-width mt-8 grid gap-6 lg:grid-cols-[350px_1fr]">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1 lg:gap-5">
          <div className={`${block} aspect-[350/220]`} />
          <div className={`${block} aspect-[350/220]`} />
        </div>
        <div className="grid content-start gap-3">
          <div className={`${block} h-10 w-64`} />
          <div className={`${block} aspect-[874/390]`} />
        </div>
      </div>

      <section className="anha-shop-width mt-12 pb-16">
        <div className={`${block} mb-5 h-7 w-48`} />
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {Array.from({ length: 8 }, (_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </ul>
      </section>
    </div>
  )
}
