"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import {
  getStoresGetAdminStoreQueryKey,
  getStoresListAdminStoresQueryKey,
  getStoresListStoreInfoChangesQueryKey,
  useStoresApproveStoreInfoChange,
  useStoresListStoreInfoChanges,
  useStoresRejectStoreInfoChange,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { cn } from "@shared/ui/lib/utils"

import { Link } from "@/i18n/navigation"

import {
  formatCount,
  formatDateTime,
  getApiErrorKind,
  getPageRange,
  infoChangeRows,
  type StoreInfoChange,
} from "./ops-helpers"
import {
  ConfirmDialog,
  CursorPager,
  OpsError,
  OpsLoading,
  ReasonDialog,
  cardClass,
  pillDanger,
  pillPrimary,
} from "./ops-ui"

const PAGE_SIZE = 10

/** Bảng "hiện tại → đề nghị" chỉ gồm các trường người bán đổi. */
function ChangeTable({ change }: { change: StoreInfoChange }) {
  const t = useTranslations("adminOps.storeReview.infoChange")
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-[#6b6863]">
        <tr>
          <th scope="col" className="py-1.5 pr-3 font-semibold">
            {t("field")}
          </th>
          <th scope="col" className="py-1.5 pr-3 font-semibold">
            {t("current")}
          </th>
          <th scope="col" className="py-1.5 font-semibold">
            {t("requested")}
          </th>
        </tr>
      </thead>
      <tbody>
        {infoChangeRows(change).map((row) => (
          <tr key={row.field} className="border-t border-[#e6ddd2] align-top">
            <th scope="row" className="py-2 pr-3 font-medium text-[#6b6863]">
              {t(`fields.${row.field}`)}
            </th>
            <td className="py-2 pr-3 text-[#6b6863] line-through">
              {row.current}
            </td>
            <td className="py-2 font-semibold text-[#247456]">
              {row.requested}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function useRefreshStore(storeId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: getStoresGetAdminStoreQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getStoresListStoreInfoChangesQueryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: getStoresListAdminStoresQueryKey(),
      }),
    ])
}

/**
 * Thẻ duyệt yêu cầu đổi tên/SĐT/địa chỉ trên trang chi tiết gian hàng. Duyệt
 * chép giá trị mới vào gian hàng; từ chối giữ nguyên và gửi lý do cho người bán.
 */
export function InfoChangeCard({
  storeId,
  storeName,
  change,
}: {
  storeId: string
  storeName: string
  change: StoreInfoChange
}) {
  const t = useTranslations("adminOps.storeReview.infoChange")
  const tc = useTranslations("adminOps.common")
  const locale = useLocale()
  const refresh = useRefreshStore(storeId)
  const [dialog, setDialog] = useState<"approve" | "reject">()
  const done = (message: string) => ({
    onSuccess: async () => {
      toast.success(message)
      setDialog(undefined)
      await refresh()
    },
    onError: (error: unknown) =>
      toast.error(tc(`actionError.${getApiErrorKind(error)}`)),
  })
  const approve = useStoresApproveStoreInfoChange({
    mutation: done(t("approved")),
  })
  const reject = useStoresRejectStoreInfoChange({
    mutation: done(t("rejected")),
  })
  const busy = approve.isPending || reject.isPending

  return (
    <section
      aria-label={t("title")}
      className={cn(cardClass, "border-[#e3c99b] bg-[#fdf6e9] p-5")}
    >
      <h2 className="text-base font-bold text-[#252821]">{t("title")}</h2>
      <p className="mt-0.5 text-xs text-[#6b6863]">
        {t("subtitle")} ·{" "}
        {t("submittedAt", {
          time: formatDateTime(change.submittedAt, locale),
        })}
      </p>
      <div className="mt-4">
        <ChangeTable change={change} />
      </div>
      {/* Quyền duyệt (stores.review) do API kiểm tra; thiếu quyền trả 403. */}
      <div className="mt-4 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          className={pillDanger}
          disabled={busy}
          onClick={() => setDialog("reject")}
        >
          {t("reject")}
        </button>
        <button
          type="button"
          className={pillPrimary}
          disabled={busy}
          onClick={() => setDialog("approve")}
        >
          {t("approve")}
        </button>
      </div>
      <ConfirmDialog
        open={dialog === "approve"}
        title={t("approveTitle")}
        description={t("approveDescription", { name: storeName })}
        confirmLabel={t("approve")}
        pending={approve.isPending}
        onOpenChange={(open) => !open && setDialog(undefined)}
        onConfirm={() => approve.mutate({ storeId })}
      />
      <ReasonDialog
        key={dialog === "reject" ? "reject-open" : "reject-closed"}
        open={dialog === "reject"}
        title={t("rejectTitle")}
        description={t("rejectDescription", { name: storeName })}
        confirmLabel={t("reject")}
        maxLength={admin.storesRejectStoreInfoChangeBodyReasonMax}
        pattern={admin.storesRejectStoreInfoChangeBodyReasonRegExp}
        pending={reject.isPending}
        onOpenChange={(open) => !open && setDialog(undefined)}
        onConfirm={(reason) => reject.mutate({ storeId, data: { reason } })}
      />
    </section>
  )
}

/** Danh sách yêu cầu đổi thông tin đang chờ (tab "Đổi thông tin"). */
export function InfoChangeList() {
  const t = useTranslations("adminOps.storeReview.infoChange")
  const ts = useTranslations("adminOps.stores")
  const locale = useLocale()
  const [cursors, setCursors] = useState<string[]>([])
  const list = useStoresListStoreInfoChanges({
    limit: PAGE_SIZE,
    cursor: cursors.at(-1),
  })

  if (list.isPending)
    return (
      <div className={cardClass}>
        <OpsLoading label={t("loading")} />
      </div>
    )
  if (list.isError)
    return <OpsError error={list.error} onRetry={() => void list.refetch()} />

  const data = list.data
  const range = getPageRange(cursors.length, PAGE_SIZE, data.items.length)
  return (
    <>
      <div className={cn(cardClass, "overflow-x-auto")}>
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-[#fbf8f3] text-[11px] tracking-wide text-[#6b6863] uppercase">
            <tr>
              {(["store", "changes", "submitted", "action"] as const).map(
                (key) => (
                  <th key={key} scope="col" className="px-4 py-3 font-semibold">
                    {key === "action" ? (
                      <span className="sr-only">{t(`listColumns.${key}`)}</span>
                    ) : (
                      t(`listColumns.${key}`)
                    )}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {data.items.map((change) => (
              <tr
                key={change.changeId}
                className="border-t border-[#ece5dc] align-top"
              >
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#252821]">
                    {change.current.name}
                  </div>
                  <div className="text-xs text-[#6b6863]">
                    {change.storeCode ?? ts("noCode")}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <ul className="space-y-1">
                    {infoChangeRows(change).map((row) => (
                      <li key={row.field}>
                        <span className="text-[#6b6863]">
                          {t(`fields.${row.field}`)}:{" "}
                        </span>
                        <span className="font-semibold text-[#247456]">
                          {row.requested}
                        </span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="px-4 py-3 text-[#6b6863]">
                  {formatDateTime(change.submittedAt, locale)}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Link
                    href={`/stores/${change.storeId}`}
                    className="font-semibold text-[#247456] hover:underline"
                  >
                    {t("review")}
                  </Link>
                </td>
              </tr>
            ))}
            {!data.items.length && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-10 text-center text-[#6b6863]"
                >
                  {t("empty")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <CursorPager
        summary={ts("summary", {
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
  )
}
