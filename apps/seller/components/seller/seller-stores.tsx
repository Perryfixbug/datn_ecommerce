"use client"

import {
  getSellerStoresGetStoreQueryKey,
  getSellerStoresListQueryKey,
  useSellerStoreSubmissionSubmit,
  useSellerStoresGetStore,
  useSellerStoresList,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { Plus, Search, Store } from "lucide-react"
import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { cn } from "@shared/ui/lib/utils"

import { Link } from "@/i18n/navigation"

import {
  OwnerProfileLink,
  OwnerProfileRequiredNotice,
} from "./owner-profile-fields"
import {
  MAX_STORES_PER_SELLER,
  canSubmitVerification,
  countStoresByStatus,
  filterStores,
  getSellerErrorInfo,
  parseStoreId,
  resolveCurrentStore,
  storeLimitReached,
  storeStatusTone,
  verificationTone,
  type SellerAccountStoreSummary,
  type StoreFilter,
} from "./seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "./seller-query-state"
import {
  SellerBadge,
  SellerMetric,
  SellerNotice,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "./seller-ui"

const FILTERS: StoreFilter[] = ["all", "HoatDong", "TamDong", "BiKhoa"]

export function SellerStores() {
  const t = useTranslations("seller")
  const selectedId = parseStoreId(useSearchParams().get("store"))
  const stores = useSellerStoresList()
  const [filter, setFilter] = useState<StoreFilter>("all")
  const [search, setSearch] = useState("")
  const items = stores.data?.items ?? []
  const counts = countStoresByStatus(items)
  const visible = filterStores(items, filter, search)
  const current = resolveCurrentStore(items, selectedId)
  // Đủ 3 cửa hàng (mọi trạng thái) thì khóa tạo mới; backend vẫn chặn 409.
  const limitReached = storeLimitReached(items.length)
  const limitText = t("stores.createLimit", { max: MAX_STORES_PER_SELLER })

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("stores.title")}
        description={t("stores.description")}
        actions={
          limitReached ? (
            <button
              type="button"
              disabled
              title={limitText}
              aria-describedby="seller-store-limit"
              className={sellerButton.primary}
            >
              <Plus size={16} aria-hidden />
              {t("stores.createShort")}
            </button>
          ) : (
            <Link href="/stores/new" className={sellerButton.primary}>
              <Plus size={16} aria-hidden />
              {t("stores.createShort")}
            </Link>
          )
        }
      />

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SellerMetric
          label={t("stores.summary.total")}
          value={stores.data ? counts.all : undefined}
        />
        <SellerMetric
          label={t("stores.summary.active")}
          value={stores.data ? counts.HoatDong : undefined}
        />
        <SellerMetric
          label={t("stores.summary.pending")}
          value={
            stores.data
              ? items.filter((item) => item.verificationStatus === "ChoDuyet")
                  .length
              : undefined
          }
        />
        <SellerMetric
          label={t("stores.summary.revenue")}
          note={t("common.notAvailable")}
        />
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t("stores.filterLabel")}
          className="flex flex-wrap gap-1 rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] p-1"
        >
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className="rounded-md px-3 py-1.5 text-sm text-[#252821] aria-selected:border aria-selected:border-[#65be9c] aria-selected:bg-[#e8f3ee] aria-selected:font-semibold aria-selected:text-[#247456]"
            >
              {key === "all" ? t("stores.filters.all") : t(`status.${key}`)}{" "}
              <span className="text-xs text-[#8a847c]">{counts[key]}</span>
            </button>
          ))}
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">{t("stores.searchLabel")}</span>
          <Search
            size={16}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#8a847c]"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("stores.searchPlaceholder")}
            className={cn(sellerField.input, "pl-9")}
          />
        </label>
      </div>

      {stores.isPending && (
        <div className="space-y-4" aria-busy="true">
          <SellerSkeleton className="h-44" />
          <SellerSkeleton className="h-44" />
        </div>
      )}
      {stores.isError && (
        <SellerQueryError
          error={stores.error}
          onRetry={() => stores.refetch()}
        />
      )}
      {stores.data && !items.length && (
        <SellerNotice>{t("stores.empty")}</SellerNotice>
      )}
      {stores.data && items.length > 0 && !visible.length && (
        <SellerNotice>{t("stores.noMatch")}</SellerNotice>
      )}
      {visible.length > 0 && (
        <ul className="space-y-4">
          {visible.map((store) => (
            <StoreCard
              key={store.storeId}
              store={store}
              managing={store.storeId === current?.storeId}
            />
          ))}
        </ul>
      )}

      {limitReached ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[#d8ccbe] px-6 py-10 text-center opacity-80">
          <span className="grid size-11 place-items-center rounded-full bg-[#ece6dd] text-[#8a847c]">
            <Plus size={20} aria-hidden />
          </span>
          <p className="font-semibold">{t("stores.create")}</p>
          <p id="seller-store-limit" className="text-xs text-[#8a847c]">
            {limitText}
          </p>
        </div>
      ) : (
        <Link
          href="/stores/new"
          className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[#d8ccbe] px-6 py-10 text-center transition-colors hover:border-[#65be9c] hover:bg-[#f3efe9]"
        >
          <span className="grid size-11 place-items-center rounded-full bg-[#e8f3ee] text-[#247456]">
            <Plus size={20} aria-hidden />
          </span>
          <span className="font-semibold">{t("stores.create")}</span>
          <span className="text-sm text-[#6b6863]">
            {t("stores.createHint")}
          </span>
          <span className="text-xs text-[#8a847c]">{limitText}</span>
        </Link>
      )}
    </section>
  )
}

function StoreCard({
  store,
  managing,
}: {
  store: SellerAccountStoreSummary
  managing: boolean
}) {
  const t = useTranslations("seller")
  const queryClient = useQueryClient()
  const errorMessage = useSellerMutationErrorMessage()
  const [ownerRequired, setOwnerRequired] = useState(false)
  const submission = useSellerStoreSubmissionSubmit({
    mutation: {
      onMutate: () => setOwnerRequired(false),
      onSuccess: async () => {
        toast.success(t("stores.submitted"))
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getSellerStoresListQueryKey(),
          }),
          queryClient.invalidateQueries({
            queryKey: getSellerStoresGetStoreQueryKey(store.storeId),
          }),
        ])
      },
      onError: (error) => {
        // Hồ sơ chủ chưa đủ: chỉ dẫn sang trang hồ sơ chủ thay vì báo lỗi chung.
        if (getSellerErrorInfo(error).code === "OWNER_PROFILE_REQUIRED") {
          setOwnerRequired(true)
          toast.error(t("ownerProfile.required"))
          return
        }
        toast.error(errorMessage(error, t("stores.submitFailed")))
      },
    },
  })
  const allowSubmit = canSubmitVerification(store.verificationStatus)

  return (
    <li
      className={cn(
        "rounded-lg border bg-[#f3efe9] p-5",
        managing ? "border-[#65be9c]" : "border-[#ddd5cb]"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-[#e6ddd1] text-[#8a7560]">
            <Store size={24} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{store.name}</h2>
              {managing && (
                <SellerBadge tone="green">{t("stores.managing")}</SellerBadge>
              )}
            </div>
            <p className="text-sm text-[#6b6863]">
              {store.code
                ? t("stores.code", { code: store.code })
                : t("stores.codePending")}
            </p>
            <p className="text-sm text-[#6b6863]">{store.province}</p>
          </div>
        </div>
        <SellerBadge tone={storeStatusTone(store.status)}>
          {t(`status.${store.status}`)}
        </SellerBadge>
      </div>

      <dl className="mt-4 grid gap-3 rounded-lg bg-[#fbf8f3] p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-[#6b6863]">{t("stores.verificationLabel")}</dt>
          <dd className="mt-1">
            <SellerBadge tone={verificationTone(store.verificationStatus)}>
              {t(`verification.${store.verificationStatus}`)}
            </SellerBadge>
          </dd>
        </div>
        <div>
          <dt className="text-[#6b6863]">{t("stores.statsLabel")}</dt>
          <dd className="mt-1 text-[#8a847c]">{t("common.notAvailable")}</dd>
        </div>
      </dl>

      <div className="mt-3 space-y-2">
        {store.status === "TamDong" && (
          <SellerNotice tone="amber">{t("stores.pausedNote")}</SellerNotice>
        )}
        {store.status === "BiKhoa" && (
          <SellerNotice tone="red">{t("stores.lockedNote")}</SellerNotice>
        )}
        {store.verificationStatus === "ChoDuyet" && (
          <SellerNotice tone="amber">{t("stores.pendingNote")}</SellerNotice>
        )}
        {store.verificationStatus === "TuChoi" && (
          <RejectionReason storeId={store.storeId} />
        )}
        {ownerRequired && <OwnerProfileRequiredNotice />}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href={{ pathname: "/", query: { store: store.storeId } }}
          className={sellerButton.primary}
        >
          {t("stores.manage")}
        </Link>
        <Link
          href={{ pathname: "/store", query: { store: store.storeId } }}
          className={sellerButton.outline}
        >
          {t("stores.edit")}
        </Link>
        {allowSubmit && (
          <button
            type="button"
            className={sellerButton.outline}
            disabled={submission.isPending}
            onClick={() => submission.mutate({ storeId: store.storeId })}
          >
            {submission.isPending
              ? t("stores.submitting")
              : store.verificationStatus === "TuChoi"
                ? t("stores.resubmit")
                : t("stores.submit")}
          </button>
        )}
        {store.verificationStatus === "TuChoi" && (
          <OwnerProfileLink className={sellerButton.outline} />
        )}
      </div>
    </li>
  )
}

/** Lý do từ chối chỉ có trong chi tiết cửa hàng nên tải riêng khi cần. */
function RejectionReason({ storeId }: { storeId: string }) {
  const t = useTranslations("seller.stores")
  const details = useSellerStoresGetStore(storeId)
  const reason = details.data?.rejectionReason
  return (
    <SellerNotice tone="red">
      {reason ? t("rejectedNote", { reason }) : t("rejectedNoReason")}
    </SellerNotice>
  )
}
