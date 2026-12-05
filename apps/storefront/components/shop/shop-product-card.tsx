import { ImageOff, Star } from "lucide-react"
import { useTranslations } from "next-intl"
import { productPath } from "@shared/ui/lib/public-refs"
import { Link } from "@/i18n/navigation"
import { ProductQuickBuy } from "./product-quick-buy"
import {
  backgroundImage,
  formatRating,
  formatVnd,
  isDisplayableImage,
} from "./shop-helpers"
import type { ProductCard } from "./shop-types"

/**
 * Thẻ sản phẩm theo khung Figma the-san-pham: ảnh vuông, tên, giá, đánh giá,
 * lượt bán; khi rê chuột hoặc focus hiện lớp phủ "Mua ngay" / "Thêm vào giỏ
 * hàng". Bấm vào thẻ (kể cả vùng phủ) mở trang chi tiết; hai nút mở hộp chọn
 * phân loại rồi chuyển tới thanh toán hoặc giỏ hàng. Dùng được ở cả Server và
 * Client Component.
 */
export function ShopProductCard({ product }: { product: ProductCard }) {
  const t = useTranslations("shop.catalog")
  const href = productPath(product)
  const rating = formatRating(product.ratingAverage)

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-lg bg-[#f3efe9]">
      <div className="relative aspect-square bg-[#ece5da]">
        {isDisplayableImage(product.image) ? (
          <div
            role="img"
            aria-label={product.name}
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: backgroundImage(product.image) }}
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-[#9a948c]">
            <span className="grid justify-items-center gap-2 text-xs">
              <ImageOff aria-hidden className="size-6" strokeWidth={1.5} />
              {t("noImage")}
            </span>
          </div>
        )}
        {!product.inStock && (
          <span className="absolute top-3 left-3 rounded-full bg-[#252821]/80 px-2.5 py-1 text-xs font-semibold text-white">
            {t("outOfStock")}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-4 pt-3.5 pb-4">
        <h3 className="line-clamp-2 text-[15px] font-semibold text-[#252821]">
          <Link
            href={href}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {product.name}
          </Link>
        </h3>
        <p className="text-xs text-[#6b6863]">{product.storeName}</p>
        <p className="text-[15px] font-semibold text-[#247456]">
          {formatVnd(product.price)}
        </p>
        <p className="flex items-center gap-1 text-xs text-[#6b6863]">
          <Star
            aria-hidden
            className="size-3.5 fill-[#c98a2b] text-[#c98a2b]"
            strokeWidth={1.5}
          />
          {rating
            ? t("rating", { rating, count: product.reviewCount })
            : t("noRating")}
        </p>
        <p className="text-xs text-[#6b6863]">
          {t("sold", { count: product.soldCount })}
          {product.provinceName ? ` · ${product.provinceName}` : ""}
        </p>
      </div>
      {/* Lớp phủ luôn để chuột xuyên qua: bấm vào vùng tối vẫn trúng liên kết
          phủ toàn thẻ (tên sản phẩm) và mở chi tiết; chỉ hai nút nhận chuột. */}
      <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center bg-[#3d3a35]/70 px-5 pt-[calc(50%-46px)] opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-md:hidden">
        <div className="grid w-full gap-3 group-focus-within:pointer-events-auto group-hover:pointer-events-auto">
          <ProductQuickBuy productId={product.productId} name={product.name} />
        </div>
      </div>
    </article>
  )
}
