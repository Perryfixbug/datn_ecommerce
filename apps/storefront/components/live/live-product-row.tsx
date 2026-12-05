import { ImageOff } from "lucide-react"
import { useTranslations } from "next-intl"

import { formatVnd } from "@/components/shop/shop-helpers"
import { Link } from "@/i18n/navigation"

import { liveProductHref, type LiveProduct } from "./live-helpers"

// Thẻ sản phẩm gắn kèm dùng chung cho trang xem livestream và video ngắn.

export function ProductThumb({ product }: { product: LiveProduct }) {
  return (
    <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded bg-[#ece5da] text-[#9a948c]">
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh sản phẩm từ URL lưu trữ.
        <img src={product.imageUrl} alt="" className="size-full object-cover" />
      ) : (
        <ImageOff aria-hidden className="size-5" strokeWidth={1.5} />
      )}
    </div>
  )
}

export function ProductRow({ product }: { product: LiveProduct }) {
  const t = useTranslations("live.watch")
  return (
    <Link
      href={liveProductHref(product)}
      className="flex items-center gap-3 rounded-lg bg-[#f3efe9] p-2 hover:bg-[#ece5da]"
    >
      <ProductThumb product={product} />
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-medium text-[#252821]">
          {product.name}
        </span>
        <span className="text-sm font-semibold text-[#247456]">
          {product.minPrice
            ? t("fromPrice", { price: formatVnd(product.minPrice) })
            : t("noPrice")}
        </span>
      </span>
    </Link>
  )
}
