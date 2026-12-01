"use client"

import {
  getSellerStoresGetAppearanceQueryKey,
  useCatalogCategoriesList,
  useProductsList,
  useSellerStoresGetAppearance,
  useSellerStoresGetStore,
  useSellerStoresUpdateAppearance,
  useSellerStoresUpdateCategories,
} from "@shared/api-client/shop"
import {
  MediaUpload,
  MediaUploadList,
} from "@shared/ui/components/media-upload"
import { useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ImageOff, Monitor, Smartphone, Store } from "lucide-react"
import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { cn } from "@shared/ui/lib/utils"

import {
  COVER_TEMPLATES,
  MAX_BANNERS,
  MAX_FEATURED,
  MAX_STORE_CATEGORIES,
  toDeviceAppearance,
  toDeviceDraft,
  type DeviceDraft,
  type SellerFormErrorKey,
  type SellerStoreAppearance,
} from "./seller-forms"
import { parseStoreId, toggleLimited } from "./seller-helpers"
import {
  SellerQueryError,
  SellerSelectStore,
  useSellerMutationErrorMessage,
} from "./seller-query-state"
import {
  SellerBadge,
  SellerNotice,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "./seller-ui"
import { useSellerUpload } from "./use-seller-upload"

type Device = "desktop" | "mobile"
type DraftErrors = Partial<
  Record<
    Device,
    Partial<Record<"coverImageUrl" | "bannerUrls", SellerFormErrorKey>>
  >
>

export function SellerDecoration() {
  const t = useTranslations("seller")
  const storeId = parseStoreId(useSearchParams().get("store"))
  const appearance = useSellerStoresGetAppearance(storeId ?? "", {
    query: { enabled: Boolean(storeId), refetchOnWindowFocus: false },
  })

  if (storeId && appearance.data)
    return (
      <DecorationEditor
        key={storeId}
        storeId={storeId}
        appearance={appearance.data}
      />
    )

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("decoration.title")}
        description={t("decoration.description")}
      />
      {!storeId && <SellerSelectStore />}
      {storeId && appearance.isPending && (
        <div
          className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]"
          aria-busy="true"
        >
          <SellerSkeleton className="h-96" />
          <SellerSkeleton className="h-96" />
        </div>
      )}
      {appearance.isError && (
        <SellerQueryError
          error={appearance.error}
          onRetry={() => appearance.refetch()}
        />
      )}
    </section>
  )
}

function DecorationEditor({
  storeId,
  appearance,
}: {
  storeId: string
  appearance: SellerStoreAppearance
}) {
  const t = useTranslations("seller")
  const tError = useTranslations("seller.errors")
  const queryClient = useQueryClient()
  const errorMessage = useSellerMutationErrorMessage()
  const [device, setDevice] = useState<Device>("desktop")
  const [drafts, setDrafts] = useState<Record<Device, DeviceDraft>>(() => ({
    desktop: toDeviceDraft(appearance.desktop),
    mobile: toDeviceDraft(appearance.mobile),
  }))
  const [categoryIds, setCategoryIds] = useState<string[]>(
    () => appearance.categoryIds
  )
  const [savedCategoryIds, setSavedCategoryIds] = useState(
    () => appearance.categoryIds
  )
  const [errors, setErrors] = useState<DraftErrors>({})
  const store = useSellerStoresGetStore(storeId)
  // Có mã shop thì ảnh vào thẳng thư mục cửa hàng; chưa có thì API chuyển khi lưu.
  const upload = useSellerUpload({ storeCode: store.data?.code })
  const categories = useCatalogCategoriesList(storeId)
  const products = useProductsList(storeId, { limit: 50 })
  const updateAppearance = useSellerStoresUpdateAppearance()
  const updateCategories = useSellerStoresUpdateCategories()
  const saving = updateAppearance.isPending || updateCategories.isPending

  const draft = drafts[device]
  const deviceErrors = errors[device] ?? {}
  const setDraft = (patch: Partial<DeviceDraft>) =>
    setDrafts((state) => ({
      ...state,
      [device]: { ...state[device], ...patch },
    }))

  async function save() {
    const results = {
      desktop: toDeviceAppearance(drafts.desktop),
      mobile: toDeviceAppearance(drafts.mobile),
    }
    const nextErrors: DraftErrors = {}
    for (const key of ["desktop", "mobile"] as const) {
      const result = results[key]
      if (!result.ok) nextErrors[key] = { [result.field]: result.error }
    }
    setErrors(nextErrors)
    if (!results.desktop.ok || !results.mobile.ok) {
      if (!nextErrors[device])
        setDevice(results.desktop.ok ? "mobile" : "desktop")
      toast.error(t("decoration.invalid"))
      return
    }
    const categoriesChanged =
      categoryIds.length !== savedCategoryIds.length ||
      categoryIds.some((id, index) => id !== savedCategoryIds[index])
    try {
      const [saved, savedCategories] = await Promise.all([
        updateAppearance.mutateAsync({
          storeId,
          data: {
            desktop: results.desktop.value,
            mobile: results.mobile.value,
          },
        }),
        categoriesChanged
          ? updateCategories.mutateAsync({ storeId, data: { categoryIds } })
          : Promise.resolve(undefined),
      ])
      if (savedCategories) setSavedCategoryIds(savedCategories.categoryIds)
      queryClient.setQueryData(getSellerStoresGetAppearanceQueryKey(storeId), {
        ...saved,
        ...(savedCategories
          ? { categoryIds: savedCategories.categoryIds }
          : {}),
      })
      toast.success(t("decoration.saved"))
    } catch (error) {
      toast.error(errorMessage(error, t("decoration.saveFailed")))
    }
  }

  const errorText = (key?: SellerFormErrorKey) =>
    key ? tError(key, { max: MAX_BANNERS }) : undefined
  const categoryItems = categories.data?.items ?? []
  const productItems = products.data?.items ?? []
  const storeName = store.data?.name ?? ""

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("decoration.title")}
        description={t("decoration.description")}
        actions={
          <>
            <div
              role="tablist"
              aria-label={t("decoration.deviceLabel")}
              className="flex rounded-full border border-[#d8ccbe] bg-[#fbf8f3] p-1"
            >
              {(["desktop", "mobile"] as const).map((key) => {
                const Icon = key === "desktop" ? Monitor : Smartphone
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={device === key}
                    onClick={() => setDevice(key)}
                    className="flex h-9 items-center gap-2 rounded-full px-4 text-sm text-[#252821] aria-selected:border aria-selected:border-[#65be9c] aria-selected:bg-[#e8f3ee] aria-selected:font-semibold aria-selected:text-[#247456]"
                  >
                    <Icon size={15} aria-hidden />
                    {t(`decoration.${key}`)}
                    {errors[key] && (
                      <span className="size-1.5 rounded-full bg-[#b42318]" />
                    )}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              className={sellerButton.primary}
              disabled={saving}
              onClick={save}
            >
              {saving ? t("decoration.applying") : t("decoration.apply")}
            </button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-3 self-start rounded-lg bg-[#f3efe9] p-4">
          <div>
            <h2 className="text-lg font-semibold">{t("decoration.blocks")}</h2>
            <p className="text-sm text-[#6b6863]">
              {t("decoration.blocksHint")}
            </p>
          </div>

          <Block title={t("decoration.cover")}>
            <fieldset className="space-y-2">
              <legend className="sr-only">{t("decoration.cover")}</legend>
              {COVER_TEMPLATES.map((template) => (
                <label
                  key={template}
                  className="flex items-center gap-2 text-sm"
                >
                  <input
                    type="radio"
                    name={`cover-${device}`}
                    value={template}
                    checked={draft.coverTemplate === template}
                    onChange={() => setDraft({ coverTemplate: template })}
                    className="size-4 accent-[#247456]"
                  />
                  {t(`decoration.templates.${template}`)}
                </label>
              ))}
            </fieldset>
            {/* Đổi thiết bị thì gắn lại ô tải để hủy lượt tải đang chạy của thiết bị trước. */}
            <MediaUpload
              key={`cover-${device}`}
              {...upload}
              id="cover-image"
              className="mt-3"
              label={t("decoration.coverImage")}
              purpose="store-banner"
              value={draft.coverImageUrl.trim() || null}
              onChange={(next) => setDraft({ coverImageUrl: next ?? "" })}
              disabled={saving}
              aria-invalid={Boolean(deviceErrors.coverImageUrl)}
              aria-describedby="cover-image-error"
            />
            <p id="cover-image-error" className={sellerField.error}>
              {errorText(deviceErrors.coverImageUrl)}
            </p>
          </Block>

          <Block
            title={t("decoration.voucher")}
            badge={t("decoration.auto")}
            hint={t("decoration.voucherHint")}
          />

          <Block
            title={t("decoration.banner")}
            badge={t("decoration.optional")}
          >
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.showBanner}
                onChange={(event) =>
                  setDraft({ showBanner: event.target.checked })
                }
                className="size-4 accent-[#247456]"
              />
              {t("decoration.showBanner")}
            </label>
            {draft.showBanner && (
              <>
                <MediaUploadList
                  key={`banner-${device}`}
                  {...upload}
                  id="banner-urls"
                  className="mt-3"
                  label={t("decoration.bannerUrls", { max: MAX_BANNERS })}
                  purpose="store-banner"
                  max={MAX_BANNERS}
                  value={draft.bannerUrls}
                  onChange={(next) => setDraft({ bannerUrls: next })}
                  disabled={saving}
                  aria-invalid={Boolean(deviceErrors.bannerUrls)}
                  aria-describedby="banner-urls-error"
                />
                <p id="banner-urls-error" className={sellerField.error}>
                  {errorText(deviceErrors.bannerUrls)}
                </p>
              </>
            )}
          </Block>

          <Block
            title={t("decoration.featured")}
            badge={t("decoration.optional")}
            hint={t("decoration.featuredHint", { max: MAX_FEATURED })}
          >
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.showFeatured}
                onChange={(event) =>
                  setDraft({ showFeatured: event.target.checked })
                }
                className="size-4 accent-[#247456]"
              />
              {t("decoration.showFeatured")}
            </label>
            {draft.showFeatured && (
              <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
                {products.isPending && <SellerSkeleton className="h-16" />}
                {products.isError && (
                  <SellerQueryError error={products.error} />
                )}
                {products.data && !productItems.length && (
                  <p className="text-xs text-[#6b6863]">
                    {t("decoration.productsEmpty")}
                  </p>
                )}
                {productItems.map((product) => {
                  const checked = draft.featuredProductIds.includes(
                    product.productId
                  )
                  return (
                    <label
                      key={product.productId}
                      className="flex items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          !checked &&
                          draft.featuredProductIds.length >= MAX_FEATURED
                        }
                        onChange={() =>
                          setDraft({
                            featuredProductIds: toggleLimited(
                              draft.featuredProductIds,
                              product.productId,
                              MAX_FEATURED
                            ),
                          })
                        }
                        className="size-4 accent-[#247456]"
                      />
                      <span className="truncate">{product.name}</span>
                    </label>
                  )
                })}
              </div>
            )}
          </Block>

          <Block
            title={t("decoration.categories")}
            badge={t("decoration.required")}
            hint={t("decoration.categoriesHint")}
          >
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {categories.isPending && <SellerSkeleton className="h-16" />}
              {categories.isError && (
                <SellerQueryError error={categories.error} />
              )}
              {categories.data && !categoryItems.length && (
                <p className="text-xs text-[#6b6863]">
                  {t("decoration.categoriesEmpty")}
                </p>
              )}
              {categoryItems.map((category) => (
                <label
                  key={category.categoryId}
                  className="flex items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={categoryIds.includes(category.categoryId)}
                    onChange={() =>
                      setCategoryIds((ids) =>
                        toggleLimited(
                          ids,
                          category.categoryId,
                          MAX_STORE_CATEGORIES
                        )
                      )
                    }
                    className="size-4 accent-[#247456]"
                  />
                  <span className="flex-1 truncate">{category.name}</span>
                  <span className="text-xs text-[#8a847c]">
                    {category.productCount}
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-[#6b6863]">
              {t("decoration.sharedCategories")}
            </p>
          </Block>
        </div>

        <Preview
          device={device}
          draft={draft}
          storeName={storeName}
          categories={categoryItems.filter((item) =>
            categoryIds.includes(item.categoryId)
          )}
          featured={productItems.filter((item) =>
            draft.featuredProductIds.includes(item.productId)
          )}
          products={productItems.slice(0, 6)}
        />
      </div>
    </section>
  )
}

function Block({
  title,
  badge,
  hint,
  children,
}: {
  title: string
  badge?: string
  hint?: string
  children?: ReactNode
}) {
  return (
    <div className="rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {badge && (
          <span className="rounded bg-[#f3efe9] px-1.5 py-0.5 text-[11px] text-[#6b6863]">
            {badge}
          </span>
        )}
      </div>
      {hint && <p className="mt-0.5 text-xs text-[#6b6863]">{hint}</p>}
      {children && <div className="mt-2">{children}</div>}
    </div>
  )
}

function isPreviewable(url: string) {
  return /^https:\/\/[^/\s]+\//.test(url)
}

function PreviewImage({ url, className }: { url: string; className?: string }) {
  if (!isPreviewable(url))
    return (
      <div
        className={cn(
          "grid place-items-center bg-[linear-gradient(120deg,#e9dccb,#d7c3a8_55%,#c9ad8c)] text-[#8a7560]",
          className
        )}
      >
        {url && <ImageOff size={20} aria-hidden />}
      </div>
    )
  // Ảnh do người bán nhập, không qua cấu hình domain của next/image.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className={cn("object-cover", className)} />
}

function Preview({
  device,
  draft,
  storeName,
  categories,
  featured,
  products,
}: {
  device: Device
  draft: DeviceDraft
  storeName: string
  categories: { categoryId: string; name: string }[]
  featured: { productId: string; name: string }[]
  products: { productId: string; name: string }[]
}) {
  const t = useTranslations("seller.decoration")
  const banners = draft.showBanner ? draft.bannerUrls : []
  const mobile = device === "mobile"

  return (
    <div
      aria-label={t("preview")}
      role="region"
      className="rounded-lg bg-[#f3efe9] p-4"
    >
      <div
        className={cn(
          "mx-auto overflow-hidden rounded-lg border border-[#ddd5cb] bg-white",
          mobile && "max-w-[360px]"
        )}
      >
        <div className="flex items-center gap-2 border-b border-[#ece6dd] px-3 py-2">
          <span className="size-2.5 rounded-full bg-[#f2a7a0]" />
          <span className="size-2.5 rounded-full bg-[#f3d38a]" />
          <span className="size-2.5 rounded-full bg-[#a8d8b9]" />
          <span className="ml-2 flex-1 truncate rounded-full bg-[#f6f1ea] px-3 py-1 text-[11px] text-[#6b6863]">
            anha.vn/shop
          </span>
        </div>
        <div className="space-y-4 p-4 text-[#252821]">
          <p className="flex items-center gap-1 text-sm font-semibold text-[#247456]">
            <ChevronLeft size={15} aria-hidden />
            {t("back")}
          </p>
          {draft.coverTemplate === "wide" ? (
            <div className="overflow-hidden rounded-lg bg-[#f6f1ea]">
              <PreviewImage
                url={draft.coverImageUrl.trim()}
                className="h-28 w-full"
              />
              <div className="flex items-center gap-3 p-3">
                <span className="-mt-8 grid size-14 place-items-center rounded-full border-4 border-white bg-[#e6ddd1] text-[#8a7560]">
                  <Store size={20} aria-hidden />
                </span>
                <strong className="truncate">{storeName}</strong>
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-lg">
              <PreviewImage
                url={draft.coverImageUrl.trim()}
                className="absolute inset-0 size-full opacity-40"
              />
              <div className="relative flex items-center gap-3 bg-[#2f3a32]/80 p-4 text-white">
                <span className="grid size-12 place-items-center rounded-full bg-[#e6ddd1] text-[#8a7560]">
                  <Store size={18} aria-hidden />
                </span>
                <strong className="truncate">{storeName}</strong>
              </div>
            </div>
          )}

          <div>
            <p className="text-sm font-semibold">{t("previewVoucher")}</p>
            <p className="mt-1 rounded bg-[#f6f1ea] px-3 py-2 text-xs text-[#6b6863]">
              {t("voucherHint")}
            </p>
          </div>

          {banners.length > 0 && (
            <div className={cn("grid gap-2", !mobile && "grid-cols-2")}>
              {banners.slice(0, 2).map((url, index) => (
                <PreviewImage
                  key={`${url}-${index}`}
                  url={url}
                  className="h-20 w-full rounded"
                />
              ))}
            </div>
          )}

          {draft.showFeatured && (
            <div>
              <p className="text-sm font-semibold">{t("featured")}</p>
              {featured.length ? (
                <ul
                  className={cn(
                    "mt-2 grid gap-2",
                    mobile ? "grid-cols-2" : "grid-cols-4"
                  )}
                >
                  {featured.map((item) => (
                    <PreviewProduct key={item.productId} name={item.name} />
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[#6b6863]">{t("noFeatured")}</p>
              )}
            </div>
          )}

          <div
            className={cn(
              "grid gap-3",
              !mobile && "grid-cols-[140px_minmax(0,1fr)]"
            )}
          >
            <div className="rounded bg-[#f6f1ea] p-2 text-xs">
              <p className="font-semibold">{t("storeCategories")}</p>
              <ul className="mt-1 space-y-1 text-[#6b6863]">
                <li className="text-[#247456]">{t("allProducts")}</li>
                {categories.map((item) => (
                  <li key={item.categoryId} className="truncate">
                    {item.name}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold">{t("allProducts")}</p>
              {products.length ? (
                <ul
                  className={cn(
                    "mt-2 grid gap-2",
                    mobile ? "grid-cols-2" : "grid-cols-3"
                  )}
                >
                  {products.map((item) => (
                    <PreviewProduct key={item.productId} name={item.name} />
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[#6b6863]">
                  {t("productsEmpty")}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3">
        <SellerNotice>
          {t("previewNote")}{" "}
          <SellerBadge tone="neutral">{t(device)}</SellerBadge>
        </SellerNotice>
      </div>
    </div>
  )
}

function PreviewProduct({ name }: { name: string }) {
  return (
    <li className="overflow-hidden rounded border border-[#ece6dd]">
      <div className="aspect-square bg-[#f1ebe3]" />
      <p className="truncate p-1.5 text-[11px]">{name}</p>
    </li>
  )
}
