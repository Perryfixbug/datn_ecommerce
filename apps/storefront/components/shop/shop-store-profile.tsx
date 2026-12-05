import {
  CalendarDays,
  MapPin,
  MessageSquareReply,
  Package,
  Star,
  Store,
} from "lucide-react"
import { categorySlugIndex, storePath } from "@shared/ui/lib/public-refs"
import { getFormatter, getTranslations } from "next-intl/server"
import { ContactStoreButton } from "@/components/engage/contact-store-button"
import { Link } from "@/i18n/navigation"
import {
  backgroundImage,
  formatRating,
  formatResponseRate,
  isDisplayableImage,
} from "./shop-helpers"
import { categoryQuery } from "./shop-search-params"
import type { PublicStore } from "./shop-types"

/** Ảnh bìa gian hàng theo cấu hình trang trí desktop/mobile (S-010). */
function StoreCover({ store }: { store: PublicStore }) {
  const desktop = isDisplayableImage(store.desktop.coverImageUrl)
    ? store.desktop.coverImageUrl
    : null
  const mobile = isDisplayableImage(store.mobile.coverImageUrl)
    ? store.mobile.coverImageUrl
    : desktop
  return (
    <>
      <div
        aria-hidden
        className="h-40 bg-[#ece5da] bg-cover bg-center md:hidden"
        style={
          mobile ? { backgroundImage: backgroundImage(mobile) } : undefined
        }
      />
      <div
        aria-hidden
        className="hidden h-56 bg-[#ece5da] bg-cover bg-center md:block"
        style={
          desktop ? { backgroundImage: backgroundImage(desktop) } : undefined
        }
      />
    </>
  )
}

/** Đầu trang gian hàng công khai (C-018): bìa, hồ sơ, chỉ số và nút nhắn tin. */
export async function ShopStoreProfile({ store }: { store: PublicStore }) {
  const [t, format] = await Promise.all([
    getTranslations("shop.store"),
    getFormatter(),
  ])
  const rating = formatRating(store.ratingAverage)
  const response = formatResponseRate(store.responseRate)
  const opened = /^\d{4}-\d{2}-\d{2}$/.test(store.openedOn)
    ? format.dateTime(new Date(`${store.openedOn}T00:00:00`), {
        dateStyle: "medium",
      })
    : store.openedOn
  const banners = [
    ...store.desktop.bannerUrls,
    ...store.mobile.bannerUrls,
  ].filter(isDisplayableImage)

  return (
    <section className="anha-shop-width pt-6">
      <div className="overflow-hidden rounded-lg bg-[#f3efe9]">
        <StoreCover store={store} />
        <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-6">
          <div className="flex items-start gap-4">
            <span
              aria-hidden
              className="-mt-14 grid size-24 shrink-0 place-items-center rounded-full border-4 border-[#f3efe9] bg-[#e3efe8] bg-cover bg-center text-[#247456]"
              style={
                isDisplayableImage(store.imageUrl)
                  ? { backgroundImage: backgroundImage(store.imageUrl) }
                  : undefined
              }
            >
              {!isDisplayableImage(store.imageUrl) && (
                <Store className="size-8" />
              )}
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold text-[#252821]">
                {store.name}
              </h1>
              <p className="mt-1 flex items-center gap-1 text-sm text-[#6b6863]">
                <MapPin aria-hidden className="size-4" />
                {store.provinceName}
              </p>
              <div className="mt-3">
                <ContactStoreButton storeId={store.storeId} />
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 text-xs text-[#6b6863]">
            <div>
              <dt className="flex items-center gap-1">
                <Star aria-hidden className="size-3.5" />
                {t("rating")}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#247456]">
                {rating
                  ? t("ratingValue", { rating, count: store.reviewCount })
                  : t("noRating")}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1">
                <MessageSquareReply aria-hidden className="size-3.5" />
                {t("responseRate")}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#247456]">
                {response ?? t("notEnoughData")}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1">
                <Package aria-hidden className="size-3.5" />
                {t("products")}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#247456]">
                {store.productCount}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1">
                <CalendarDays aria-hidden className="size-3.5" />
                {t("joined")}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#247456]">
                {opened}
              </dd>
            </div>
          </dl>
        </div>
        {store.description && (
          <p className="border-t border-[#ddd5cb] px-5 py-4 text-sm leading-6 whitespace-pre-wrap text-[#4a4741] md:px-6">
            {store.description}
          </p>
        )}
      </div>
      {banners.length > 0 && (
        <ul
          aria-label={t("banners")}
          className="mt-6 grid gap-4 md:grid-cols-2"
        >
          {banners.slice(0, 4).map((url, index) => (
            <li
              key={`${index}-${url}`}
              aria-hidden
              className="aspect-[2/1] rounded-md bg-[#ece5da] bg-cover bg-center"
              style={{ backgroundImage: backgroundImage(url) }}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Cây danh mục shop tối đa hai cấp (R-02) làm bộ lọc sản phẩm gian hàng. */
export async function ShopStoreCategories({
  store,
  active,
}: {
  store: PublicStore
  active?: string
}) {
  const t = await getTranslations("shop.store")
  const base = storePath(store)
  const { slugById } = categorySlugIndex(store.categories)
  const href = (categoryId: string) => ({
    pathname: base,
    query: categoryQuery(slugById.get(categoryId)),
  })
  const roots = store.categories.filter((item) => item.parentId == null)
  const item =
    "flex justify-between gap-2 rounded px-3 py-2 text-sm text-[#252821] hover:bg-[#ece5da] aria-[current=page]:bg-[#e3efe8] aria-[current=page]:font-semibold aria-[current=page]:text-[#163a2d]"
  return (
    <nav
      aria-label={t("categories")}
      className="grid content-start gap-0.5 rounded-md bg-[#f3efe9] p-3"
    >
      <h2 className="px-3 pb-2 text-base font-semibold text-[#252821]">
        {t("categories")}
      </h2>
      <Link
        href={base}
        aria-current={active ? undefined : "page"}
        className={item}
      >
        {t("allProducts")}
      </Link>
      {roots.map((root) => (
        <div key={root.categoryId} className="grid gap-0.5">
          <Link
            href={href(root.categoryId)}
            aria-current={active === root.categoryId ? "page" : undefined}
            className={item}
          >
            <span>{root.name}</span>
            <span className="text-xs text-[#6b6863]">{root.productCount}</span>
          </Link>
          {store.categories
            .filter((child) => child.parentId === root.categoryId)
            .map((child) => (
              <Link
                key={child.categoryId}
                href={href(child.categoryId)}
                aria-current={active === child.categoryId ? "page" : undefined}
                className={`${item} pl-6 text-[13px]`}
              >
                <span>{child.name}</span>
                <span className="text-xs text-[#6b6863]">
                  {child.productCount}
                </span>
              </Link>
            ))}
        </div>
      ))}
    </nav>
  )
}
