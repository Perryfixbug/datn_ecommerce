"use client"

import {
  getProductsListQueryKey,
  useProductsList,
  useProductsRemove,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { StoreFilter } from "@/components/seller/store-filter"
import { Link, useRouter } from "@/i18n/navigation"

import {
  formatPrice,
  moderationBadge,
  productBadge,
  productTabs,
  stockLevel,
  tabParams,
  type ProductTab,
} from "./catalog-format"
import {
  Badge,
  ConfirmDialog,
  EmptyPanel,
  ErrorPanel,
  ImagePreview,
  notifyError,
  Spinner,
  storeHref,
  ui,
} from "./catalog-ui"
import type { SellerProductsProductSummary } from "./catalog-types"

const PAGE_SIZE = 10

const stockClass = {
  out: "text-[#b42318]",
  low: "text-[#a16207]",
  ok: "text-[#252821]",
} as const

/** Danh sách sản phẩm của cửa hàng: tab trạng thái, tìm kiếm, phân trang cursor. */
export function ProductList({
  storeId,
  tab,
  search,
  cursor,
}: {
  storeId: string
  tab: ProductTab
  search: string
  cursor: string | null
}) {
  const t = useTranslations("sellerCatalog.products")
  const tc = useTranslations("sellerCatalog.common")
  const ts = useTranslations("sellerCatalog.status")
  const router = useRouter()
  const queryClient = useQueryClient()
  // Ngăn xếp cursor đã đi qua để quay lại trang trước trong phiên hiện tại.
  const [history, setHistory] = useState<(string | null)[]>([])
  const [pendingDelete, setPendingDelete] =
    useState<SellerProductsProductSummary | null>(null)

  const query = useProductsList(
    storeId,
    {
      limit: PAGE_SIZE,
      ...(search ? { search } : {}),
      ...(cursor ? { cursor } : {}),
      ...tabParams(tab),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const remove = useProductsRemove({
    mutation: {
      onSuccess: async () => {
        toast.success(t("deleted"))
        setPendingDelete(null)
        await queryClient.invalidateQueries({
          queryKey: getProductsListQueryKey(storeId),
        })
      },
      onError: (error) =>
        notifyError(error, t("deleteError"), tc("unavailable")),
    },
  })

  const navigate = (next: {
    tab?: ProductTab
    q?: string
    cursor?: string | null
  }) => {
    const params: Record<string, string> = { store: storeId }
    const nextTab = next.tab ?? tab
    const nextSearch = next.q ?? search
    if (nextTab !== "all") params.tab = nextTab
    if (nextSearch) params.q = nextSearch
    if (next.cursor) params.cursor = next.cursor
    router.push({ pathname: "/products", query: params })
  }

  const resetAndNavigate = (next: { tab?: ProductTab; q?: string }) => {
    setHistory([])
    navigate({ ...next, cursor: null })
  }

  const items = query.data?.items ?? []
  const nextCursor = query.data?.nextCursor ?? null

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={ui.pageTitle}>{t("title")}</h1>
        <div className="flex flex-wrap gap-3">
          {/* Đổi cửa hàng ngay tại trang, không phải sang Cửa hàng của tôi. */}
          <StoreFilter />
          <Link
            href={storeHref("/products/new", storeId)}
            className={ui.primary}
          >
            <Plus className="size-4" aria-hidden />
            {t("add")}
          </Link>
        </div>
      </div>

      <nav aria-label={t("tabsLabel")} className="flex flex-wrap gap-2">
        {productTabs.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === tab}
            onClick={() => resetAndNavigate({ tab: item })}
            className={cn(
              "h-8 rounded-full border px-3.5 text-sm font-medium transition",
              item === tab
                ? "border-[#247456] bg-[#e8f3ee] text-[#247456]"
                : "border-[#d8ccbe] text-[#252821] hover:bg-[#fbf8f3]"
            )}
          >
            {t(`tabs.${item}`)}
          </button>
        ))}
      </nav>

      <form
        role="search"
        className="relative"
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get("q")
          resetAndNavigate({ q: typeof value === "string" ? value.trim() : "" })
        }}
      >
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#9a948c]"
          aria-hidden
        />
        <input
          key={search}
          name="q"
          type="search"
          defaultValue={search}
          maxLength={200}
          aria-label={t("searchLabel")}
          placeholder={t("searchPlaceholder")}
          className={cn(ui.input, "pl-9")}
        />
      </form>

      {query.isPending ? (
        <div
          role="status"
          className={cn(ui.card, "flex items-center gap-2", ui.muted)}
        >
          <Spinner />
          {tc("loading")}
        </div>
      ) : query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyPanel
          title={search || tab !== "all" ? t("emptyFiltered") : t("empty")}
          description={
            search || tab !== "all" ? undefined : t("emptyDescription")
          }
          action={
            search || tab !== "all" ? (
              <button
                type="button"
                className={ui.outline}
                onClick={() => resetAndNavigate({ tab: "all", q: "" })}
              >
                {t("clearFilters")}
              </button>
            ) : (
              <Link
                href={storeHref("/products/new", storeId)}
                className={ui.primary}
              >
                {t("add")}
              </Link>
            )
          }
        />
      ) : (
        <div
          className={cn(
            "overflow-x-auto rounded-lg bg-[#f3efe9]",
            query.isFetching && "opacity-70"
          )}
          aria-busy={query.isFetching}
        >
          <table className="w-full min-w-[820px] border-collapse">
            <thead className="bg-[#fbf8f3]">
              <tr>
                <th className={ui.th}>{t("columns.product")}</th>
                <th className={ui.th}>{t("columns.variants")}</th>
                <th className={ui.th}>{t("columns.price")}</th>
                <th className={ui.th}>{t("columns.stock")}</th>
                <th className={ui.th}>{t("columns.status")}</th>
                <th className={cn(ui.th, "text-right")}>
                  {t("columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const badge = productBadge(item)
                const moderation = moderationBadge(item.moderationStatus)
                const level = stockLevel(item.stock)
                const detailHref = storeHref(
                  `/products/${item.productId}`,
                  storeId
                )
                return (
                  <tr
                    key={item.productId}
                    className="border-t border-[#ddd5cb]"
                  >
                    <td className={ui.td}>
                      <div className="flex items-center gap-3">
                        <ImagePreview
                          src={null}
                          alt={item.name}
                          className="size-11"
                        />
                        <div className="min-w-0">
                          <Link
                            href={detailHref}
                            className="line-clamp-1 font-semibold text-[#252821] hover:text-[#247456]"
                          >
                            {item.name}
                          </Link>
                          <p className="text-xs text-[#6b6863]">
                            {t("categoryRef", { id: item.categoryId })}
                            {item.code ? ` · ${item.code}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={cn(ui.td, "whitespace-nowrap")}>
                      {t("variantCount", { count: item.variantCount })}
                    </td>
                    <td
                      className={cn(ui.td, "font-semibold whitespace-nowrap")}
                    >
                      {item.variantCount > 1
                        ? t("priceFrom", { price: formatPrice(item.price) })
                        : formatPrice(item.price)}
                    </td>
                    <td
                      className={cn(ui.td, "font-semibold", stockClass[level])}
                    >
                      {item.stock}
                    </td>
                    <td className={ui.td}>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={badge.tone}>{ts(badge.key)}</Badge>
                        {moderation && (
                          <Badge tone={moderation.tone}>
                            {ts(`moderation.${moderation.key}`)}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className={ui.td}>
                      <div className="flex justify-end gap-1">
                        <Link
                          href={storeHref(
                            `/products/${item.productId}/edit`,
                            storeId
                          )}
                          className={ui.iconButton}
                          aria-label={t("editProduct", { name: item.name })}
                          title={t("edit")}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Link>
                        <Link
                          href={detailHref}
                          className={ui.iconButton}
                          aria-label={t("viewProduct", { name: item.name })}
                          title={t("view")}
                        >
                          <Eye className="size-4" aria-hidden />
                        </Link>
                        <button
                          type="button"
                          className={cn(
                            ui.iconButton,
                            "hover:bg-[#fde8e6] hover:text-[#b42318]"
                          )}
                          aria-label={t("deleteProduct", { name: item.name })}
                          title={t("delete")}
                          onClick={() => setPendingDelete(item)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {(items.length > 0 || cursor) && !query.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={ui.muted}>{t("showing", { count: items.length })}</p>
          <div className="flex gap-2">
            {cursor && (
              <button
                type="button"
                className={ui.small}
                disabled={query.isFetching}
                onClick={() => {
                  const previous = history.at(-1)
                  setHistory((stack) => stack.slice(0, -1))
                  navigate({ cursor: previous ?? null })
                }}
              >
                {history.length ? t("previous") : t("first")}
              </button>
            )}
            {nextCursor && (
              <button
                type="button"
                className={ui.small}
                disabled={query.isFetching}
                onClick={() => {
                  setHistory((stack) => [...stack, cursor])
                  navigate({ cursor: nextCursor })
                }}
              >
                {t("next")}
              </button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setPendingDelete(null)
        }}
        title={t("deleteTitle")}
        description={t("deleteDescription", {
          name: pendingDelete?.name ?? "",
        })}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        onConfirm={() => {
          if (pendingDelete)
            remove.mutate({ storeId, productId: pendingDelete.productId })
        }}
      />
    </section>
  )
}
