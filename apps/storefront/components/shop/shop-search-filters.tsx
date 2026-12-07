"use client"

import {
  useBuyerLocationsListProvinces,
  usePublicCategoriesListPublicCategories,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { useTranslations } from "next-intl"
import { useMemo, useState, type FormEvent } from "react"
import { Link, useRouter } from "@/i18n/navigation"
import { categoryTree } from "./category-tree"
import type { ProductFacets } from "./shop-types"
import {
  CATEGORY_PARAM,
  filtersToQuery,
  parseCatalogFilters,
  PRODUCT_SORTS,
  RATING_FILTERS,
  STOCK_FILTERS,
  type CatalogFilters,
} from "./shop-search-params"

const field =
  "h-10 w-full rounded-sm border border-[#d8ccbe] bg-white px-3 text-sm text-[#252821] outline-none focus:border-[#247456] disabled:opacity-60"
const label = "grid gap-1.5 text-sm font-semibold text-[#252821]"

/**
 * Bộ lọc tìm kiếm theo khung Figma bo-loc: danh mục sàn, tỉnh/thành gian
 * hàng, khoảng giá, tình trạng hàng (gồm "Hết hàng", R-17) và sắp xếp. Bộ lọc
 * nằm trên URL để chia sẻ/quay lại được.
 */
export function ShopSearchFilters({
  filters,
  facets = null,
}: {
  filters: CatalogFilters
  /** Số đếm theo danh mục và mức sao của kết quả hiện tại; null khi chưa có. */
  facets?: ProductFacets | null
}) {
  const t = useTranslations("shop.search")
  const router = useRouter()
  const categories = usePublicCategoriesListPublicCategories({
    query: { staleTime: 5 * 60_000, retry: false },
  })
  const provinces = useBuyerLocationsListProvinces({
    query: { staleTime: 60 * 60_000, retry: false },
  })
  const [draft, setDraft] = useState({
    category: filters.category ?? "",
    provinceCode: filters.provinceCode ?? "",
    minPrice: filters.minPrice ?? "",
    maxPrice: filters.maxPrice ?? "",
    stock: filters.stock as string,
    minRating: filters.minRating ? String(filters.minRating) : "",
    sort: filters.sort ?? "",
  })
  const stores = filters.tab === "stores"

  function submit(event: FormEvent) {
    event.preventDefault()
    // Chuẩn hóa qua cùng bộ đọc URL để bỏ giá trị sai định dạng.
    const { category, ...rest } = draft
    const next = parseCatalogFilters({
      q: filters.q,
      tab: filters.tab,
      [CATEGORY_PARAM]: category,
      ...rest,
    })
    router.push({ pathname: "/search", query: filtersToQuery(next) })
  }

  // Giá trị chọn là slug danh mục (tham số URL), không phải id. Lọc tách hai
  // ô: phòng (danh mục cha) rồi loại sản phẩm thuộc phòng đó.
  const tree = useMemo(
    () => categoryTree(categories.data?.items ?? []),
    [categories.data]
  )
  const picked = tree.selection(draft.category)
  const types = tree.typesOfRoom(picked.room)
  // Số sản phẩm cạnh mỗi lựa chọn; danh mục không có trong facets là 0.
  const categoryCounts = new Map(
    (facets?.categories ?? []).map((row) => [row.categoryId, row.count])
  )
  const withCount = (name: string, id: string) =>
    facets ? `${name} (${categoryCounts.get(id) ?? 0})` : name
  const ratingCount = (least: number) =>
    facets?.ratings.find((row) => row.minRating === least)?.count

  return (
    <form
      method="post"
      onSubmit={submit}
      aria-label={t("filters")}
      className="grid content-start gap-4 rounded-md bg-[#f3efe9] p-5"
    >
      <h2 className="text-base font-semibold text-[#252821]">{t("filters")}</h2>
      {!stores && (
        <>
          <label className={label}>
            {t("room")}
            <AnhaSelect
              className={field}
              value={picked.room}
              disabled={!categories.isSuccess}
              onValueChange={(next) =>
                setDraft((d) => ({ ...d, category: next }))
              }
              options={[
                {
                  value: "",
                  label: categories.isError
                    ? t("categoriesUnavailable")
                    : t("allCategories"),
                },
                ...tree.roots.map((room) => ({
                  value: tree.slugOf(room.categoryId),
                  label: withCount(room.name, room.categoryId),
                })),
              ]}
            />
          </label>
          <label className={label}>
            {t("productType")}
            <AnhaSelect
              className={field}
              value={picked.type}
              disabled={!picked.room || types.length === 0}
              onValueChange={(next) =>
                setDraft((d) => ({ ...d, category: next || picked.room }))
              }
              options={[
                {
                  value: "",
                  label: picked.room ? t("allTypes") : t("pickRoomFirst"),
                },
                ...types.map((type) => ({
                  value: tree.slugOf(type.categoryId),
                  label: withCount(type.name, type.categoryId),
                })),
              ]}
            />
          </label>
        </>
      )}
      <label className={label}>
        {t("province")}
        <AnhaSelect
          className={field}
          value={draft.provinceCode}
          disabled={!provinces.isSuccess}
          onValueChange={(next) =>
            setDraft((d) => ({ ...d, provinceCode: next }))
          }
          options={[
            {
              value: "",
              label: provinces.isError
                ? t("provincesUnavailable")
                : t("allProvinces"),
            },
            ...(provinces.data?.items ?? []).map((province) => ({
              value: province.code,
              label: province.name,
            })),
          ]}
        />
      </label>
      {!stores && (
        <>
          <fieldset className="grid gap-1.5">
            <legend className="text-sm font-semibold text-[#252821]">
              {t("price")}
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <input
                className={field}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                aria-label={t("minPrice")}
                placeholder={t("minPrice")}
                value={draft.minPrice}
                onChange={(event) =>
                  setDraft((d) => ({
                    ...d,
                    minPrice: event.target.value.replace(/\D/g, ""),
                  }))
                }
              />
              <input
                className={field}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                aria-label={t("maxPrice")}
                placeholder={t("maxPrice")}
                value={draft.maxPrice}
                onChange={(event) =>
                  setDraft((d) => ({
                    ...d,
                    maxPrice: event.target.value.replace(/\D/g, ""),
                  }))
                }
              />
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold text-[#252821]">
              {t("stock")}
            </legend>
            {STOCK_FILTERS.map((value) => (
              <label
                key={value}
                className="flex items-center gap-2 text-sm text-[#252821]"
              >
                <input
                  type="radio"
                  name="stock"
                  value={value}
                  checked={draft.stock === value}
                  onChange={() => setDraft((d) => ({ ...d, stock: value }))}
                  className="accent-[#247456]"
                />
                {t(`stockOptions.${value}`)}
              </label>
            ))}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold text-[#252821]">
              {t("rating")}
            </legend>
            {["", ...RATING_FILTERS.map(String)].map((value) => {
              const count = value ? ratingCount(Number(value)) : undefined
              return (
                <label
                  key={value || "all"}
                  className="flex items-center gap-2 text-sm text-[#252821]"
                >
                  <input
                    type="radio"
                    name="minRating"
                    value={value}
                    checked={draft.minRating === value}
                    onChange={() =>
                      setDraft((d) => ({ ...d, minRating: value }))
                    }
                    className="accent-[#247456]"
                  />
                  {value ? (
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="text-[#e0a526]">
                        {"★".repeat(Number(value))}
                        <span className="text-[#d8ccbe]">
                          {"★".repeat(5 - Number(value))}
                        </span>
                      </span>
                      {value === "5"
                        ? t("ratingFive")
                        : t("ratingAtLeast", { stars: Number(value) })}
                      {count !== undefined && (
                        <span className="text-[#6b6863]">({count})</span>
                      )}
                    </span>
                  ) : (
                    t("ratingAll")
                  )}
                </label>
              )
            })}
          </fieldset>
          <label className={label}>
            {t("sort")}
            <AnhaSelect
              className={field}
              value={draft.sort}
              onValueChange={(next) => setDraft((d) => ({ ...d, sort: next }))}
              options={[
                { value: "", label: t("sortDefault") },
                ...PRODUCT_SORTS.filter(
                  (value) => value !== "relevance" || filters.q
                ).map((value) => ({
                  value,
                  label: t(`sortOptions.${value}`),
                })),
              ]}
            />
          </label>
        </>
      )}
      <button
        type="submit"
        className="h-10 rounded-sm bg-[#65be9c] text-sm font-semibold text-[#163a2d] hover:bg-[#57b08e]"
      >
        {t("apply")}
      </button>
      <Link
        href={{
          pathname: "/search",
          query: filtersToQuery({
            q: filters.q,
            tab: filters.tab,
            stock: "ConHang",
          }),
        }}
        className="text-center text-sm font-semibold text-[#247456] hover:underline"
      >
        {t("reset")}
      </Link>
    </form>
  )
}
