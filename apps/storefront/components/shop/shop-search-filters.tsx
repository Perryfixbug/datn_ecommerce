"use client"

import {
  useBuyerLocationsListProvinces,
  usePublicCategoriesListPublicCategories,
} from "@shared/api-client/shop"
import { useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"
import { Link, useRouter } from "@/i18n/navigation"
import {
  filtersToQuery,
  parseCatalogFilters,
  PRODUCT_SORTS,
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
export function ShopSearchFilters({ filters }: { filters: CatalogFilters }) {
  const t = useTranslations("shop.search")
  const router = useRouter()
  const categories = usePublicCategoriesListPublicCategories({
    query: { staleTime: 5 * 60_000, retry: false },
  })
  const provinces = useBuyerLocationsListProvinces({
    query: { staleTime: 60 * 60_000, retry: false },
  })
  const [draft, setDraft] = useState({
    categoryId: filters.categoryId ?? "",
    provinceCode: filters.provinceCode ?? "",
    minPrice: filters.minPrice ?? "",
    maxPrice: filters.maxPrice ?? "",
    stock: filters.stock as string,
    sort: filters.sort ?? "",
  })
  const stores = filters.tab === "stores"

  function submit(event: FormEvent) {
    event.preventDefault()
    // Chuẩn hóa qua cùng bộ đọc URL để bỏ giá trị sai định dạng.
    const next = parseCatalogFilters({
      q: filters.q,
      tab: filters.tab,
      ...draft,
    })
    router.push({ pathname: "/search", query: filtersToQuery(next) })
  }

  const topCategories = (categories.data?.items ?? []).filter(
    (item) => item.parentId == null
  )
  const childrenOf = (id: string) =>
    (categories.data?.items ?? []).filter((item) => item.parentId === id)

  return (
    <form
      onSubmit={submit}
      aria-label={t("filters")}
      className="grid content-start gap-4 rounded-md bg-[#f3efe9] p-5"
    >
      <h2 className="text-base font-semibold text-[#252821]">{t("filters")}</h2>
      {!stores && (
        <label className={label}>
          {t("category")}
          <select
            className={field}
            value={draft.categoryId}
            disabled={!categories.isSuccess}
            onChange={(event) =>
              setDraft((d) => ({ ...d, categoryId: event.target.value }))
            }
          >
            <option value="">
              {categories.isError
                ? t("categoriesUnavailable")
                : t("allCategories")}
            </option>
            {topCategories.map((category) => [
              <option key={category.categoryId} value={category.categoryId}>
                {category.name}
              </option>,
              ...childrenOf(category.categoryId).map((child) => (
                <option key={child.categoryId} value={child.categoryId}>
                  {`— ${child.name}`}
                </option>
              )),
            ])}
          </select>
        </label>
      )}
      <label className={label}>
        {t("province")}
        <select
          className={field}
          value={draft.provinceCode}
          disabled={!provinces.isSuccess}
          onChange={(event) =>
            setDraft((d) => ({ ...d, provinceCode: event.target.value }))
          }
        >
          <option value="">
            {provinces.isError ? t("provincesUnavailable") : t("allProvinces")}
          </option>
          {provinces.data?.items.map((province) => (
            <option key={province.code} value={province.code}>
              {province.name}
            </option>
          ))}
        </select>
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
          <label className={label}>
            {t("sort")}
            <select
              className={field}
              value={draft.sort}
              onChange={(event) =>
                setDraft((d) => ({ ...d, sort: event.target.value }))
              }
            >
              <option value="">{t("sortDefault")}</option>
              {PRODUCT_SORTS.filter(
                (value) => value !== "relevance" || filters.q
              ).map((value) => (
                <option key={value} value={value}>
                  {t(`sortOptions.${value}`)}
                </option>
              ))}
            </select>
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
