"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import {
  getStoresGetAdminStoreQueryKey,
  getStoresListAdminStoresQueryKey,
  useStoresListAdminStores,
  useStoresListStoreInfoChanges,
  useStoresUnlockAdminStore,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { cn } from "@shared/ui/lib/utils"

import { Link, useRouter } from "@/i18n/navigation"

import {
  STORE_BADGE_TONE,
  STORE_TABS,
  STORE_TAB_QUERY,
  formatCount,
  formatDate,
  getApiErrorKind,
  getPageRange,
  getStoreActions,
  getStoreBadge,
  type StoreSummary,
  type StoreTab,
} from "./ops-helpers"
import {
  ConfirmDialog,
  CursorPager,
  OpsAvatar,
  OpsBadge,
  OpsError,
  OpsLoading,
  OpsPageHeader,
  cardClass,
  chipClass,
  fieldClass,
  pillOutline,
} from "./ops-ui"
import { InfoChangeList } from "./store-info-changes"

const PAGE_SIZE = 10

/** Số lượng gian hàng của một tab, lấy từ `total` của API (limit 1). */
function TabCount({ tab }: { tab: StoreTab }) {
  const locale = useLocale()
  const stores = useStoresListAdminStores(
    { ...STORE_TAB_QUERY[tab], limit: 1 },
    { query: { enabled: tab !== "changes" } }
  )
  // Tab "Đổi thông tin" đếm yêu cầu đang chờ, không phải gian hàng.
  const changes = useStoresListStoreInfoChanges(
    { limit: 1 },
    { query: { enabled: tab === "changes", retry: false } }
  )
  const data = tab === "changes" ? changes.data : stores.data
  if (!data) return null
  return (
    <span className="text-xs text-[#6b6863]">
      {formatCount(data.total, locale)}
    </span>
  )
}

export function StoreList({ tab, search }: { tab: StoreTab; search?: string }) {
  const t = useTranslations("adminOps.stores")
  const tc = useTranslations("adminOps.common")
  const locale = useLocale()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [input, setInput] = useState(search ?? "")
  const [cursors, setCursors] = useState<string[]>([])
  const [unlockTarget, setUnlockTarget] = useState<StoreSummary>()
  const params = {
    ...STORE_TAB_QUERY[tab],
    limit: PAGE_SIZE,
    search,
    cursor: cursors.at(-1),
  }
  const list = useStoresListAdminStores(params, {
    query: { enabled: tab !== "changes" },
  })

  const unlock = useStoresUnlockAdminStore({
    mutation: {
      onSuccess: async (_, { storeId }) => {
        toast.success(t("toast.unlock"))
        setUnlockTarget(undefined)
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getStoresListAdminStoresQueryKey(),
          }),
          queryClient.invalidateQueries({
            queryKey: getStoresGetAdminStoreQueryKey(storeId),
          }),
        ])
      },
      onError: (error) =>
        toast.error(tc(`actionError.${getApiErrorKind(error)}`)),
    },
  })

  function navigate(next: { tab?: StoreTab; search?: string }) {
    const query: Record<string, string> = {}
    const nextTab = next.tab ?? tab
    const nextSearch = "search" in next ? next.search : search
    if (nextTab !== "all") query.status = nextTab
    if (nextSearch) query.q = nextSearch
    setCursors([])
    router.replace({ pathname: "/stores", query })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = input
      .trim()
      .slice(0, admin.storesListAdminStoresQuerySearchMax)
    navigate({ search: value || undefined })
  }

  const data = list.data
  const range = data
    ? getPageRange(cursors.length, PAGE_SIZE, data.items.length)
    : undefined

  return (
    <section className="space-y-6">
      <OpsPageHeader title={t("title")} description={t("description")} />

      <div
        role="group"
        aria-label={t("statusFilter")}
        className="flex flex-wrap gap-2"
      >
        {STORE_TABS.map((item) => (
          <button
            key={item}
            type="button"
            className={chipClass}
            aria-pressed={tab === item}
            onClick={() => navigate({ tab: item })}
          >
            {t(`tabs.${item}`)}
            <TabCount tab={item} />
          </button>
        ))}
      </div>

      {tab === "changes" && <InfoChangeList />}

      {tab !== "changes" && (
        <form role="search" className="flex flex-wrap gap-3" onSubmit={submit}>
          <input
            type="search"
            aria-label={t("searchLabel")}
            className={cn(fieldClass, "min-w-56 flex-1")}
            placeholder={t("searchPlaceholder")}
            value={input}
            maxLength={admin.storesListAdminStoresQuerySearchMax}
            onChange={(event) => setInput(event.target.value)}
          />
          <button type="submit" className={pillOutline}>
            {tc("search")}
          </button>
        </form>
      )}

      {tab !== "changes" && list.isPending && (
        <div className={cardClass}>
          <OpsLoading label={t("loading")} />
        </div>
      )}
      {tab !== "changes" && list.isError && (
        <OpsError error={list.error} onRetry={() => void list.refetch()} />
      )}
      {tab !== "changes" && data && range && (
        <>
          <div className={cn(cardClass, "overflow-x-auto")}>
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[#fbf8f3] text-[11px] tracking-wide text-[#6b6863] uppercase">
                <tr>
                  {(
                    [
                      "store",
                      "owner",
                      "region",
                      "created",
                      "status",
                      "action",
                    ] as const
                  ).map((key) => (
                    <th
                      key={key}
                      scope="col"
                      className="px-4 py-3 font-semibold"
                    >
                      {key === "action" ? (
                        <span className="sr-only">{t(`columns.${key}`)}</span>
                      ) : (
                        t(`columns.${key}`)
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((store) => {
                  const badge = getStoreBadge(store)
                  const actions = getStoreActions(store)
                  return (
                    <tr
                      key={store.storeId}
                      className="border-t border-[#ece5dc] align-middle"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <OpsAvatar name={store.name} image={store.image} />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#252821]">
                              {store.name}
                            </div>
                            <div className="text-xs text-[#6b6863]">
                              {store.code ?? t("noCode")}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{store.sellerName}</td>
                      <td className="px-4 py-3">{store.province || "—"}</td>
                      <td className="px-4 py-3 text-[#6b6863]">
                        {formatDate(store.createdAt, locale)}
                      </td>
                      <td className="px-4 py-3">
                        <OpsBadge tone={STORE_BADGE_TONE[badge]}>
                          {t(`badge.${badge}`)}
                        </OpsBadge>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {actions.includes("unlock") ? (
                          <button
                            type="button"
                            className="font-semibold text-[#247456] hover:underline"
                            onClick={() => setUnlockTarget(store)}
                          >
                            {t("actions.unlock")}
                          </button>
                        ) : (
                          <Link
                            href={`/stores/${store.storeId}`}
                            className="font-semibold text-[#247456] hover:underline"
                          >
                            {badge === "pending"
                              ? t("actions.review")
                              : t("actions.detail")}
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {!data.items.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-[#6b6863]"
                    >
                      {search ? t("emptySearch") : t("empty")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <CursorPager
            summary={t("summary", {
              from: range.from,
              to: range.to,
              total: formatCount(data.total, locale),
            })}
            hasPrevious={cursors.length > 0}
            hasNext={Boolean(data.nextCursor)}
            onPrevious={() => setCursors((previous) => previous.slice(0, -1))}
            onNext={() => {
              const cursor = data.nextCursor
              if (cursor) setCursors((previous) => [...previous, cursor])
            }}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(unlockTarget)}
        title={t("unlockDialog.title")}
        description={t("unlockDialog.description", {
          name: unlockTarget?.name ?? "",
        })}
        confirmLabel={t("actions.unlock")}
        pending={unlock.isPending}
        onOpenChange={(open) => {
          if (!open) setUnlockTarget(undefined)
        }}
        onConfirm={() => {
          if (unlockTarget) unlock.mutate({ storeId: unlockTarget.storeId })
        }}
      />
    </section>
  )
}
