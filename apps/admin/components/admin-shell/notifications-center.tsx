"use client"

import {
  getNotificationsListNotificationsQueryKey,
  notificationsListNotifications,
  useNotificationsGetNotification,
  useNotificationsMarkAllRead,
} from "@shared/api-client/admin"
import { Bell, Flag, ShieldAlert, Store } from "lucide-react"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import { getApiErrorKind } from "./api-error"
import { ApiErrorNotice } from "./api-state"
import {
  groupByDay,
  notificationIconKey,
  notificationTargetHref,
} from "./notification-helpers"

type NotificationPage = Awaited<
  ReturnType<typeof notificationsListNotifications>
>
type NotificationItem = NotificationPage["items"][number]

// Tiền tố chung của mọi query danh sách thông báo (kể cả badge trên header).
const LIST_PREFIX = ["/api/v1/admin/notifications"] as const
const PAGE_SIZE = 20

function useDateFormat() {
  const locale = useLocale()
  const tag = locale === "vi" ? "vi-VN" : locale
  const time = new Intl.DateTimeFormat(tag, {
    hour: "2-digit",
    minute: "2-digit",
  })
  const full = new Intl.DateTimeFormat(tag, {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
  return {
    time: (value: string) => time.format(new Date(value)),
    full: (value: string) => full.format(new Date(value)),
  }
}

function NotificationTypeIcon({ type }: { type: string }) {
  switch (notificationIconKey(type)) {
    case "case":
      return <Flag aria-hidden size={15} />
    case "report":
      return <ShieldAlert aria-hidden size={15} />
    case "store":
      return <Store aria-hidden size={15} />
    case "bell":
      return <Bell aria-hidden size={15} />
  }
}

function NotificationRow({
  item,
  selected,
  today,
  onSelect,
}: {
  item: NotificationItem
  selected: boolean
  today: boolean
  onSelect: () => void
}) {
  const t = useTranslations("adminShell.notifications")
  const format = useDateFormat()
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={`flex w-full gap-3 rounded-md px-3 py-3 text-left transition-colors hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-[#247456] focus-visible:outline-none ${selected ? "bg-[#e8f3ee]" : ""}`}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-[#b42318]">
          <NotificationTypeIcon type={item.type} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <strong
              className={`text-sm ${item.read ? "font-medium" : "font-semibold"}`}
            >
              {item.title}
            </strong>
            {!item.read && (
              <span
                className="mt-1.5 size-2 shrink-0 rounded-full bg-[#b42318]"
                aria-label={t("unreadDot")}
              />
            )}
          </span>
          <span className="mt-0.5 line-clamp-1 block text-xs text-[#6b6863]">
            {item.content}
          </span>
          <span className="mt-1 block text-[11px] text-[#8a857e]">
            {today ? format.time(item.sentAt) : format.full(item.sentAt)}
          </span>
        </span>
      </button>
    </li>
  )
}

function NotificationDetail({
  id,
  wasUnread,
  onMarkedRead,
}: {
  id: string | null
  wasUnread: boolean
  onMarkedRead: () => void
}) {
  const t = useTranslations("adminShell.notifications")
  const format = useDateFormat()
  const detail = useNotificationsGetNotification(id ?? "", {
    query: { enabled: Boolean(id) },
  })
  const loaded = detail.isSuccess

  // Mở chi tiết khiến API đánh dấu đã đọc; làm mới danh sách và badge sau đó.
  // Sau khi làm mới, mục đã đọc nên hiệu ứng không lặp lại.
  useEffect(() => {
    if (loaded && wasUnread) onMarkedRead()
  }, [loaded, wasUnread, onMarkedRead])

  if (!id)
    return <p className="text-sm text-[#6b6863]">{t("detail.placeholder")}</p>
  if (detail.isPending)
    return (
      <p role="status" className="text-sm text-[#6b6863]">
        {t("detail.loading")}
      </p>
    )
  if (detail.isError)
    return getApiErrorKind(detail.error) === "notOpen" ? (
      <p role="alert" className="text-sm text-[#b42318]">
        {t("detail.notFound")}
      </p>
    ) : (
      <ApiErrorNotice error={detail.error} onRetry={() => detail.refetch()} />
    )

  const item = detail.data
  const targetHref = notificationTargetHref(item.target)
  return (
    <article>
      <h2 className="text-lg leading-snug font-semibold">{item.title}</h2>
      <p className="mt-1 text-xs text-[#6b6863]">{format.full(item.sentAt)}</p>
      <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap">
        {item.content}
      </p>
      <dl className="mt-4 grid gap-2 border-t border-[#e6ded3] pt-3 text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-[#6b6863]">{t("detail.type")}</dt>
          <dd className="font-semibold">{item.type}</dd>
        </div>
        {item.relatedObject && (
          <div className="flex justify-between gap-3">
            <dt className="text-[#6b6863]">{t("detail.related")}</dt>
            <dd className="font-semibold break-all">{item.relatedObject}</dd>
          </div>
        )}
      </dl>
      {targetHref && (
        <Link
          href={targetHref}
          className="mt-4 inline-flex h-10 items-center rounded-full bg-[#247456] px-5 text-sm font-semibold text-white hover:bg-[#1d5f46] focus-visible:ring-2 focus-visible:ring-[#247456] focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {t("detail.openStore")}
        </Link>
      )}
    </article>
  )
}

export function NotificationsCenter() {
  const t = useTranslations("adminShell.notifications")
  const queryClient = useQueryClient()
  const [onlyUnread, setOnlyUnread] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const params = { limit: PAGE_SIZE, read: onlyUnread ? false : undefined }

  const list = useInfiniteQuery({
    queryKey: [...getNotificationsListNotificationsQueryKey(params), "pages"],
    queryFn: ({ pageParam, signal }) =>
      notificationsListNotifications(
        { ...params, cursor: pageParam },
        undefined,
        signal
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

  const refreshLists = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: LIST_PREFIX })
  }, [queryClient])

  const markAll = useNotificationsMarkAllRead({
    mutation: {
      onSuccess: (result) => {
        toast.success(t("markedAll", { count: result.updatedCount }))
        refreshLists()
      },
      onError: () => toast.error(t("markAllFailed")),
    },
  })

  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  const unreadCount = list.data?.pages[0]?.unreadCount
  const selected = items.find((item) => item.id === selectedId)

  const groups = groupByDay(items, new Date())

  return (
    <div className="mx-auto max-w-[976px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-tight font-bold tracking-tight md:text-[36px]">
            {t("title")}
          </h1>
          <p className="mt-2 text-sm text-[#6b6863]">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          className="h-11 rounded-full border border-[#d8ccbe] bg-white px-5 text-sm font-semibold hover:bg-[#f3efe9] disabled:opacity-55"
          disabled={markAll.isPending || unreadCount === 0}
          onClick={() => markAll.mutate()}
        >
          {markAll.isPending ? t("markingAll") : t("markAll")}
        </button>
      </div>

      <div role="group" aria-label={t("filter")} className="flex gap-2">
        {(
          [
            [false, t("all")],
            [true, t("unread")],
          ] as const
        ).map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={onlyUnread === value}
            onClick={() => {
              setOnlyUnread(value)
              setSelectedId(null)
            }}
            className="h-8 rounded-full border border-[#ddd5cb] bg-white px-4 text-xs font-medium hover:bg-[#f3efe9] aria-pressed:border-[#247456] aria-pressed:bg-[#e8f3ee] aria-pressed:font-semibold aria-pressed:text-[#247456]"
          >
            {label}
            {value && unreadCount !== undefined && (
              <span className="ml-1.5 text-[#6b6863]">{unreadCount}</span>
            )}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <section
          aria-label={t("listLabel")}
          className="rounded-lg bg-[#f3efe9] p-3"
        >
          {list.isPending && (
            <p role="status" className="p-3 text-sm text-[#6b6863]">
              {t("loading")}
            </p>
          )}
          {list.isError && (
            <ApiErrorNotice error={list.error} onRetry={() => list.refetch()} />
          )}
          {list.isSuccess && items.length === 0 && (
            <p className="p-3 text-sm text-[#6b6863]">
              {onlyUnread ? t("emptyUnread") : t("empty")}
            </p>
          )}
          {(
            [
              ["today", groups.today],
              ["earlier", groups.earlier],
            ] as const
          ).map(
            ([key, group]) =>
              group.length > 0 && (
                <div key={key}>
                  <h2 className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-[#6b6863] uppercase">
                    {t(key)}
                  </h2>
                  <ul className="space-y-1">
                    {group.map((item) => (
                      <NotificationRow
                        key={item.id}
                        item={item}
                        today={key === "today"}
                        selected={item.id === selectedId}
                        onSelect={() => setSelectedId(item.id)}
                      />
                    ))}
                  </ul>
                </div>
              )
          )}
          {list.hasNextPage && (
            <div className="p-3 text-center">
              <button
                type="button"
                className="anha-admin-button bg-white"
                disabled={list.isFetchingNextPage}
                onClick={() => list.fetchNextPage()}
              >
                {list.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
              </button>
            </div>
          )}
        </section>

        <aside
          aria-label={t("detail.label")}
          className="rounded-lg bg-[#f3efe9] p-5 lg:sticky lg:top-4"
        >
          <NotificationDetail
            id={selectedId}
            wasUnread={selected ? !selected.read : false}
            onMarkedRead={refreshLists}
          />
        </aside>
      </div>
    </div>
  )
}
