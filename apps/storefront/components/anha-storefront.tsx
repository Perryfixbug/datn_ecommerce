import { ChevronRight, CircleCheck, Headset, Trophy, Truck } from "lucide-react"
import { Lora } from "next/font/google"
import Image from "next/image"
import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"
import { Link } from "@/i18n/navigation"
import { getServerSession } from "@/lib/auth-server"
import { loadCategoryIndex } from "@/lib/public-ref"
import { withSessionRefresh } from "@/lib/refresh-navigation"
import { ChatbotWidget } from "./chatbot/chatbot-widget"
import { ShopFooter } from "./shop/shop-footer"
import { ShopHeader } from "./shop/shop-header"
import {
  backgroundImage,
  isDisplayableImage,
  safeInternalPath,
} from "./shop/shop-helpers"
import { ShopProductFeed, type FeedSource } from "./shop/shop-product-feed"
import { roomQuery, shopRooms } from "./shop/shop-rooms"
import { categoryQuery } from "./shop/shop-search-params"
import { ShopState, type ShopStateKind } from "./shop/shop-state"
import { ShopProductCard } from "./shop/shop-product-card"
import type { HomepageItem, ProductCard, ProductPage } from "./shop/shop-types"
import "./anha-storefront.css"

// Font serif cho tiêu đề "Danh mục nổi bật" và nhãn phòng theo Figma.
const serif = Lora({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600"],
  variable: "--font-anha-serif",
})

/** Vỏ chung của khu người mua: đầu trang, nội dung, chân trang. */
export async function AnhaStorefront({
  children,
  search,
  searchAction,
}: {
  children: ReactNode
  search: string
  searchAction: string
}) {
  // getServerSession dùng React.cache: dùng chung lượt đọc phiên với ShopHeader.
  const session = await withSessionRefresh(getServerSession)
  return (
    <div className={`anha-shop ${serif.variable}`}>
      <ShopHeader search={search} searchAction={searchAction} />
      <main>{children}</main>
      <ShopFooter />
      <ChatbotWidget
        userId={session?.user.role === "NguoiMua" ? session.user.id : null}
      />
    </div>
  )
}

/** Khung ảnh banner/quảng cáo từ cấu hình trang chủ; có đích thì bấm được. */
function PromoImage({
  item,
  className,
}: {
  item: HomepageItem
  className: string
}) {
  const image = isDisplayableImage(item.imageUrl) ? item.imageUrl : null
  const target = safeInternalPath(item.targetUrl)
  const content = (
    <div
      role="img"
      aria-label={item.title}
      className={`bg-[#ece5da] bg-cover bg-center ${className}`}
      style={image ? { backgroundImage: backgroundImage(image) } : undefined}
    />
  )
  return target ? (
    <Link href={target} className="block">
      {content}
    </Link>
  ) : (
    content
  )
}

/**
 * Banner đầu trang: dùng banner đầu tiên đã xuất bản (A-018–A-028); chưa có
 * cấu hình thì dùng ảnh mặc định của Figma.
 */
export async function Hero({ banner }: { banner?: HomepageItem | null }) {
  const t = await getTranslations("shop.home")
  if (banner && isDisplayableImage(banner.imageUrl))
    return (
      <PromoImage
        item={banner}
        className="aspect-[1440/408] max-h-[520px] min-h-[190px] w-full"
      />
    )
  return (
    <div className="relative aspect-[1440/408] max-h-[520px] min-h-[190px] w-full">
      <Image
        src="/anha-home-banner.png"
        alt={t("heroAlt")}
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
    </div>
  )
}

/**
 * Các mục trang chủ sau banner chính theo thứ tự quản trị: quảng cáo là ảnh,
 * mục danh mục là tiêu đề kèm các danh mục sàn dẫn tới trang tìm kiếm.
 */
export async function HomepageSections({
  items,
}: {
  items: readonly HomepageItem[]
}) {
  if (!items.length) return null
  const [t, categories] = await Promise.all([
    getTranslations("shop.home"),
    items.some((item) => item.kind === "category-section")
      ? loadCategoryIndex()
      : null,
  ])
  return (
    <div className="anha-shop-width mt-12 grid gap-10">
      {items.map((item) =>
        item.kind === "category-section" ? (
          <section key={item.itemId}>
            <h2 className="text-[28px] font-semibold text-[#252821]">
              {item.title}
            </h2>
            {item.categories.length ? (
              <ul className="mt-4 flex flex-wrap gap-3">
                {item.categories.map((category) => (
                  <li key={category.categoryId}>
                    <Link
                      href={{
                        pathname: "/search",
                        query: categoryQuery(
                          categories?.slugById.get(category.categoryId)
                        ),
                      }}
                      className="inline-flex h-10 items-center rounded-full border border-[#d8ccbe] bg-white px-5 text-sm font-medium text-[#252821] hover:border-[#247456] hover:text-[#247456]"
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[#6b6863]">{t("emptySection")}</p>
            )}
          </section>
        ) : (
          <section key={item.itemId} aria-label={item.title}>
            <PromoImage
              item={item}
              className="aspect-[1248/300] w-full rounded-md"
            />
          </section>
        )
      )}
    </div>
  )
}

const benefits = [
  { key: "quality", Icon: Trophy },
  { key: "warranty", Icon: CircleCheck },
  { key: "shipping", Icon: Truck },
  { key: "support", Icon: Headset },
] as const

function RoomTile({
  label,
  query,
  image,
  className,
  sizes,
}: {
  label: string
  query: Record<string, string>
  image: string
  className: string
  sizes: string
}) {
  return (
    <Link
      href={{ pathname: "/search", query }}
      className={`group relative block overflow-hidden rounded-md ${className}`}
    >
      <Image
        src={image}
        alt=""
        fill
        sizes={sizes}
        className="object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent px-4 pt-10 pb-3 font-[family-name:var(--font-anha-serif)] text-xl font-medium text-white sm:text-[26px]">
        {label}
      </span>
    </Link>
  )
}

/** Khối dịch vụ + "Danh mục nổi bật" theo khung Figma trang-chu. */
export async function HighlightedRooms() {
  const [t, { idBySlug }] = await Promise.all([
    getTranslations("shop"),
    loadCategoryIndex(),
  ])
  const [living, bedroom, dining] = shopRooms
  const tile = (room: (typeof shopRooms)[number]) => {
    const label = t(`rooms.${room.key}`)
    return { label, query: roomQuery(room, label, idBySlug) }
  }

  return (
    <section className="anha-shop-width relative mt-5">
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 left-[18%] rounded-sm bg-[#f3ebe0] max-lg:left-0"
      />
      <div className="relative grid grid-cols-2 gap-x-4 gap-y-4 px-4 pt-6 pb-2 lg:grid-cols-4 lg:px-3">
        {benefits.map(({ key, Icon }) => (
          <div key={key} className="flex items-center gap-3 lg:justify-center">
            <Icon
              aria-hidden
              className="size-6 shrink-0 text-[#252821]"
              strokeWidth={1.5}
            />
            <div>
              <strong className="block text-sm font-semibold text-[#252821]">
                {t(`benefits.${key}.title`)}
              </strong>
              <small className="text-xs text-[#6b6863]">
                {t(`benefits.${key}.detail`)}
              </small>
            </div>
          </div>
        ))}
      </div>
      <div className="relative grid gap-6 pb-12 lg:grid-cols-[350px_1fr] lg:pr-0">
        <div className="grid grid-cols-2 gap-4 max-lg:order-2 max-lg:px-4 lg:grid-cols-1 lg:gap-5 lg:pt-4">
          <RoomTile
            {...tile(bedroom)}
            image="/anha-feature-bedroom.jpg"
            className="aspect-[350/220]"
            sizes="(max-width: 1024px) 45vw, 350px"
          />
          <RoomTile
            {...tile(dining)}
            image="/anha-feature-dining.jpg"
            className="aspect-[350/220]"
            sizes="(max-width: 1024px) 45vw, 350px"
          />
        </div>
        <div className="grid content-start gap-3 max-lg:px-4">
          <h2 className="font-[family-name:var(--font-anha-serif)] text-[clamp(1.75rem,3.2vw,2.75rem)] leading-tight font-semibold text-[#252821]">
            {t("home.featured")}
          </h2>
          <RoomTile
            {...tile(living)}
            image="/anha-feature-living.jpg"
            className="aspect-[874/390]"
            sizes="(max-width: 1024px) 92vw, 874px"
          />
        </div>
      </div>
    </section>
  )
}

/** Dải vòng tròn "Khám phá danh mục sản phẩm". */
export async function RoomNavigation() {
  const [t, { idBySlug }] = await Promise.all([
    getTranslations("shop"),
    loadCategoryIndex(),
  ])
  return (
    <section className="anha-shop-width mt-12 border-t border-[#ddd5cb] pt-8">
      <h2 className="text-[28px] font-semibold text-[#252821]">
        {t("home.explore")}
      </h2>
      <div className="relative mt-5">
        <ul className="flex snap-x gap-6 overflow-x-auto pb-2 [scrollbar-width:none] lg:justify-between">
          {shopRooms.map((room) => {
            const { key, image } = room
            const label = t(`rooms.${key}`)
            return (
              <li key={key} className="shrink-0 snap-start">
                <Link
                  href={{
                    pathname: "/search",
                    query: roomQuery(room, label, idBySlug),
                  }}
                  className="group grid w-[clamp(110px,14vw,180px)] justify-items-center gap-3 text-center"
                >
                  <span className="relative block aspect-square w-full overflow-hidden rounded-full bg-[#ece5da]">
                    <Image
                      src={image}
                      alt=""
                      fill
                      sizes="180px"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </span>
                  <strong className="text-sm font-semibold text-[#252821] group-hover:text-[#247456]">
                    {label}
                  </strong>
                </Link>
              </li>
            )
          })}
        </ul>
        <ChevronRight
          aria-hidden
          className="pointer-events-none absolute top-[38%] right-0 hidden size-9 rounded-full bg-white p-2 text-[#6b6863] shadow-md max-lg:block"
        />
      </div>
    </section>
  )
}

/**
 * Mục lưới sản phẩm theo khung Figma. Trang đầu tải ở server; lỗi 404 hiển
 * thị "API nghiệp vụ chưa được mở", các trang sau tải ở client bằng "Xem thêm".
 */
export async function ProductSection({
  title,
  source,
  initial,
  divider = false,
  emptyMessage,
  excludeProductId,
}: {
  title: string
  source: FeedSource
  initial: { status: "ready"; data: ProductPage } | { status: ShopStateKind }
  divider?: boolean
  emptyMessage?: string
  excludeProductId?: string
}) {
  return (
    <section
      className={`anha-shop-width mt-12 ${divider ? "border-t border-[#ddd5cb] pt-8" : ""}`}
    >
      <h2 className="text-[28px] font-semibold text-[#252821]">{title}</h2>
      <div className="mt-5">
        {initial.status === "unavailable" ? (
          <ShopState kind="unavailable" />
        ) : (
          <ShopProductFeed
            source={source}
            initialPage={initial.status === "ready" ? initial.data : null}
            emptyMessage={emptyMessage}
            excludeProductId={excludeProductId}
          />
        )}
      </div>
    </section>
  )
}

/** Mục lưới sản phẩm cố định (gợi ý, sản phẩm cửa hàng) kèm liên kết xem thêm. */
export async function ProductListSection({
  title,
  result,
  more,
  divider = true,
}: {
  title: string
  result:
    | { status: "ready"; data: { items: ProductCard[] } }
    | { status: ShopStateKind }
  more?: { href: string; label: string }
  divider?: boolean
}) {
  return (
    <section
      className={`anha-shop-width mt-12 ${divider ? "border-t border-[#ddd5cb] pt-8" : ""}`}
    >
      <h2 className="text-[28px] font-semibold text-[#252821]">{title}</h2>
      <div className="mt-5">
        {result.status !== "ready" ? (
          <ShopState kind={result.status} />
        ) : result.data.items.length ? (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {result.data.items.map((product) => (
              <li key={product.productId}>
                <ShopProductCard product={product} />
              </li>
            ))}
          </ul>
        ) : (
          <ShopState kind="empty" />
        )}
      </div>
      {more && (
        <Link className="anha-shop-more" href={more.href}>
          {more.label}
        </Link>
      )}
    </section>
  )
}
