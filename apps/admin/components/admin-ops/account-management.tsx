"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import {
  getAccountsGetAdminAccountQueryKey,
  getAccountsListAdminAccountsQueryKey,
  useAccountsGetAdminAccount,
  useAccountsListAdminAccounts,
  useAccountsLockAdminAccount,
  useAccountsUnlockAdminAccount,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"

import { useRouter } from "@/i18n/navigation"

import {
  ACCOUNT_ROLE_BY_PARAM,
  ACCOUNT_ROLE_PARAMS,
  ACCOUNT_STATUS_TONE,
  canChangeAccountStatus,
  formatCount,
  formatDate,
  formatDateTime,
  getApiErrorKind,
  getPageRange,
  maskEmail,
  maskPhone,
  type AccountRoleParam,
  type AccountStatus,
  type AccountSummary,
} from "./ops-helpers"
import {
  CursorPager,
  OpsAvatar,
  OpsBadge,
  OpsError,
  OpsLoading,
  OpsPageHeader,
  ReasonDialog,
  cardClass,
  chipClass,
  fieldClass,
  pillDanger,
  pillOutline,
  pillPrimary,
} from "./ops-ui"

const PAGE_SIZE = 20

type StatusTarget = Pick<AccountSummary, "accountId" | "name" | "status">

/** Tổng số tài khoản theo vai trò, lấy từ `total` của API (limit 1). */
function RoleCount({ role }: { role: AccountRoleParam }) {
  const locale = useLocale()
  const { data } = useAccountsListAdminAccounts({
    role: ACCOUNT_ROLE_BY_PARAM[role],
    limit: 1,
  })
  if (!data) return null
  return <> · {formatCount(data.total, locale)}</>
}

function AccountPanel({
  accountId,
  onChangeStatus,
}: {
  accountId: string
  onChangeStatus: (target: StatusTarget) => void
}) {
  const t = useTranslations("adminOps.accounts")
  const locale = useLocale()
  const detail = useAccountsGetAdminAccount(accountId)

  if (detail.isPending)
    return (
      <aside className={cardClass}>
        <OpsLoading />
      </aside>
    )
  if (detail.isError)
    return (
      <aside>
        <OpsError error={detail.error} onRetry={() => void detail.refetch()} />
      </aside>
    )

  const account = detail.data
  const editable = canChangeAccountStatus(account.role)
  return (
    <aside
      aria-label={t("detailLabel")}
      className={cn(cardClass, "self-start p-5")}
    >
      <div className="flex items-center gap-3">
        <OpsAvatar name={account.name} size={44} />
        <div>
          <p className="text-lg font-bold text-[#252821]">{account.name}</p>
          <p className="text-xs text-[#6b6863]">{t(`role.${account.role}`)}</p>
        </div>
      </div>
      <div className="mt-3">
        <OpsBadge tone={ACCOUNT_STATUS_TONE[account.status]}>
          {t(`status.${account.status}`)}
        </OpsBadge>
      </div>
      <dl className="mt-4 divide-y divide-[#ece5dc] border-t border-[#ece5dc] text-sm">
        {(
          [
            ["email", maskEmail(account.email)],
            ["phone", maskPhone(account.phone)],
            ["createdAt", formatDate(account.createdAt, locale)],
            ["lastLoginAt", formatDateTime(account.lastLoginAt, locale)],
            ["updatedAt", formatDateTime(account.updatedAt, locale)],
          ] as const
        ).map(([key, value]) => (
          <div key={key} className="flex justify-between gap-4 py-2">
            <dt className="text-[#6b6863]">{t(`fields.${key}`)}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex justify-end">
        {editable ? (
          <button
            type="button"
            className={cn(
              account.status === "BiKhoa" ? pillPrimary : pillDanger,
              "h-10"
            )}
            onClick={() => onChangeStatus(account)}
          >
            {account.status === "BiKhoa" ? t("unlock") : t("lock")}
          </button>
        ) : (
          <p className="text-xs text-[#6b6863]">{t("staffLocked")}</p>
        )}
      </div>
    </aside>
  )
}

export function AccountManagement({
  role,
  status,
  search,
}: {
  role: AccountRoleParam
  status?: AccountStatus
  search?: string
}) {
  const t = useTranslations("adminOps.accounts")
  const tc = useTranslations("adminOps.common")
  const locale = useLocale()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [input, setInput] = useState(search ?? "")
  const [cursors, setCursors] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string>()
  const [target, setTarget] = useState<StatusTarget>()
  const list = useAccountsListAdminAccounts({
    role: ACCOUNT_ROLE_BY_PARAM[role],
    status,
    search,
    limit: PAGE_SIZE,
    cursor: cursors.at(-1),
  })

  const mutationOptions = (message: string) => ({
    mutation: {
      onSuccess: async (_: unknown, { accountId }: { accountId: string }) => {
        toast.success(message)
        setTarget(undefined)
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getAccountsListAdminAccountsQueryKey(),
          }),
          queryClient.invalidateQueries({
            queryKey: getAccountsGetAdminAccountQueryKey(accountId),
          }),
        ])
      },
      onError: (error: unknown) =>
        toast.error(tc(`actionError.${getApiErrorKind(error)}`)),
    },
  })
  const lock = useAccountsLockAdminAccount(mutationOptions(t("toast.lock")))
  const unlock = useAccountsUnlockAdminAccount(
    mutationOptions(t("toast.unlock"))
  )

  function navigate(next: {
    role?: AccountRoleParam
    status?: AccountStatus | null
    search?: string | null
  }) {
    const query: Record<string, string> = {}
    query.role = next.role ?? role
    const nextStatus =
      next.status === null ? undefined : (next.status ?? status)
    const nextSearch =
      next.search === null ? undefined : (next.search ?? search)
    if (nextStatus) query.status = nextStatus
    if (nextSearch) query.q = nextSearch
    setCursors([])
    setSelectedId(undefined)
    router.replace({ pathname: "/accounts", query })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = input
      .trim()
      .slice(0, admin.accountsListAdminAccountsQuerySearchMax)
    navigate({ search: value || null })
  }

  const data = list.data
  const activeId = selectedId ?? data?.items[0]?.accountId
  const range = data
    ? getPageRange(cursors.length, PAGE_SIZE, data.items.length)
    : undefined
  const locking = target?.status !== "BiKhoa"

  return (
    <section className="space-y-6">
      <OpsPageHeader
        title={t("title")}
        description={t("description")}
        actions={
          role === "staff" ? (
            <button
              type="button"
              className={pillPrimary}
              disabled
              title={t("addStaffSoon")}
            >
              {t("addStaff")}
              <span className="ml-2 rounded-full bg-white/60 px-2 py-0.5 text-[11px]">
                {t("addStaffSoon")}
              </span>
            </button>
          ) : undefined
        }
      />

      <div role="group" aria-label={t("roleFilter")} className="flex gap-2">
        {ACCOUNT_ROLE_PARAMS.map((item) => (
          <button
            key={item}
            type="button"
            className={cn(chipClass, "font-semibold")}
            aria-pressed={role === item}
            onClick={() => navigate({ role: item, status: null, search: null })}
          >
            {t(`tabs.${item}`)}
            <RoleCount role={item} />
          </button>
        ))}
      </div>

      <form role="search" className="flex flex-wrap gap-3" onSubmit={submit}>
        <input
          type="search"
          aria-label={t("searchLabel")}
          className={cn(fieldClass, "min-w-56 flex-1")}
          placeholder={t("searchPlaceholder")}
          value={input}
          maxLength={admin.accountsListAdminAccountsQuerySearchMax}
          onChange={(event) => setInput(event.target.value)}
        />
        <AnhaSelect
          aria-label={t("statusFilter")}
          className={cn(fieldClass, "w-auto min-w-40")}
          value={status ?? ""}
          onValueChange={(value) =>
            navigate({
              status: (value || null) as AccountStatus | null,
            })
          }
          options={[
            { value: "", label: t("allStatuses") },
            { value: "HoatDong", label: t("status.HoatDong") },
            { value: "BiKhoa", label: t("status.BiKhoa") },
          ]}
        />
        <button type="submit" className={pillOutline}>
          {tc("search")}
        </button>
      </form>

      {list.isError ? (
        <OpsError error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <div className={cn(cardClass, "overflow-x-auto p-2")}>
              {list.isPending ? (
                <OpsLoading label={t("loading")} />
              ) : (
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-[#fbf8f3] text-xs text-[#6b6863]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t("columns.account")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t("columns.createdAt")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        {t("columns.status")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.items.map((account) => {
                      const selected = account.accountId === activeId
                      return (
                        <tr
                          key={account.accountId}
                          aria-selected={selected}
                          className={cn(
                            "border-t border-[#ece5dc]",
                            selected && "bg-[#e8f3ee]"
                          )}
                        >
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              className="flex items-center gap-3 text-left"
                              aria-pressed={selected}
                              onClick={() => setSelectedId(account.accountId)}
                            >
                              <OpsAvatar name={account.name} size={32} />
                              <span>
                                <span className="block font-semibold text-[#252821]">
                                  {account.name}
                                </span>
                                <span className="block text-xs text-[#6b6863]">
                                  {maskEmail(account.email)}
                                </span>
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-[#6b6863]">
                            {formatDate(account.createdAt, locale)}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <OpsBadge
                                tone={ACCOUNT_STATUS_TONE[account.status]}
                              >
                                {t(`status.${account.status}`)}
                              </OpsBadge>
                              {account.status === "BiKhoa" &&
                                canChangeAccountStatus(account.role) && (
                                  <button
                                    type="button"
                                    className="rounded border border-[#d8ccbe] bg-white px-2 py-1 text-xs font-semibold text-[#247456] hover:border-[#247456]"
                                    onClick={() => setTarget(account)}
                                  >
                                    {t("unlockShort")}
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {data && !data.items.length && (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-3 py-10 text-center text-[#6b6863]"
                        >
                          {search || status ? t("emptySearch") : t("empty")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
            {data && range && (
              <CursorPager
                summary={t("summary", {
                  from: range.from,
                  to: range.to,
                  total: formatCount(data.total, locale),
                })}
                hasPrevious={cursors.length > 0}
                hasNext={Boolean(data.nextCursor)}
                onPrevious={() => {
                  setSelectedId(undefined)
                  setCursors((previous) => previous.slice(0, -1))
                }}
                onNext={() => {
                  const cursor = data.nextCursor
                  if (!cursor) return
                  setSelectedId(undefined)
                  setCursors((previous) => [...previous, cursor])
                }}
              />
            )}
          </div>
          {activeId && (
            <AccountPanel
              key={activeId}
              accountId={activeId}
              onChangeStatus={setTarget}
            />
          )}
        </div>
      )}

      <ReasonDialog
        key={target?.accountId ?? "none"}
        open={Boolean(target)}
        title={locking ? t("lockDialog.title") : t("unlockDialog.title")}
        description={t(
          locking ? "lockDialog.description" : "unlockDialog.description",
          { name: target?.name ?? "" }
        )}
        confirmLabel={locking ? t("lock") : t("unlock")}
        danger={locking}
        maxLength={
          locking
            ? admin.accountsLockAdminAccountBodyReasonMax
            : admin.accountsUnlockAdminAccountBodyReasonMax
        }
        pattern={
          locking
            ? admin.accountsLockAdminAccountBodyReasonRegExp
            : admin.accountsUnlockAdminAccountBodyReasonRegExp
        }
        pending={lock.isPending || unlock.isPending}
        onOpenChange={(open) => !open && setTarget(undefined)}
        onConfirm={(reason) => {
          if (!target) return
          const variables = { accountId: target.accountId, data: { reason } }
          if (locking) lock.mutate(variables)
          else unlock.mutate(variables)
        }}
      />
    </section>
  )
}
