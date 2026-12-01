"use client"

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import {
  getShopNotificationsGetNotificationQueryKey,
  getShopNotificationsListNotificationsQueryKey,
  shopNotificationsListNotifications,
  useShopNotificationsGetNotification,
  useShopNotificationsMarkAllNotificationsRead,
  useShopNotificationsMarkNotificationRead,
  type ShopNotificationsListNotificationsQueryResult,
} from "@shared/api-client/shop"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import {
  Bell,
  CreditCard,
  MessageCircle,
  Package,
  RotateCcw,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"
import { displayTimestamp } from "@/lib/shop-account-projections"

import { notificationDay } from "./commerce/commerce-helpers"
import { BackLink } from "./commerce/commerce-ui"
import { notificationTargetHref } from "./engage/engage-helpers"
import {
  engageOutline,
  QueryStatus,
  useEngageErrorText,
} from "./engage/engage-ui"

type NotificationType =
  ShopNotificationsListNotificationsQueryResult["items"][number]["type"]

// Record đầy đủ: loại thông báo mới sau codegen sẽ báo lỗi typecheck tại đây.
const TYPE_ICONS: Record<NotificationType, LucideIcon> = {
  DonHang: Package,
  ThanhToan: CreditCard,
  HoanTien: RotateCcw,
  TranhChap: ShieldAlert,
  TinNhan: MessageCircle,
  HeThong: Bell,
}

const PAGE_SIZE = 20

function SentAt({ value }: { value: string }) {
  const t = useTranslations("engage.notifications")
  const day = notificationDay(value)
  return (
    <time dateTime={value}>
      {day.kind === "other"
        ? displayTimestamp(value)
        : t(day.kind, { time: day.time })}
    </time>
  )
}

/**
 * Trang thông báo người mua theo khung Figma thong-bao: GET chỉ đọc, đánh dấu
 * đã đọc bằng POST (R-06), phân trang cursor và lọc chưa đọc.
 */
export function BuyerNotifications() {
  const t = useTranslations("engage.notifications")
  const common = useTranslations("engage.common")
  const errorText = useEngageErrorText()
  const client = useQueryClient()
  const [unread, setUnread] = useState(false)
  const [selected, setSelected] = useState<string>()
  const filter = unread ? { read: false } : {}
  const queue = useInfiniteQuery({
    queryKey: [
      ...getShopNotificationsListNotificationsQueryKey(filter),
      "infinite",
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      shopNotificationsListNotifications(
        {
          limit: PAGE_SIZE,
          ...filter,
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        undefined,
        signal
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  })
  const detail = useShopNotificationsGetNotification(selected ?? "", {
    query: { enabled: selected !== undefined, retry: false },
  })
  const refreshList = () =>
    client.invalidateQueries({
      queryKey: getShopNotificationsListNotificationsQueryKey(),
    })
  const markOne = useShopNotificationsMarkNotificationRead({
    mutation: {
      onSuccess: async (result) => {
        client.setQueryData(
          getShopNotificationsGetNotificationQueryKey(result.id),
          result
        )
        await refreshList()
      },
      onError: (error) => toast.error(errorText(error, t("markFailed"))),
    },
  })
  const markAll = useShopNotificationsMarkAllNotificationsRead({
    mutation: {
      onSuccess: async () => {
        toast.success(t("markedAll"))
        await Promise.all([
          refreshList(),
          client.invalidateQueries({
            queryKey: getShopNotificationsGetNotificationQueryKey(
              selected ?? ""
            ),
          }),
        ])
      },
      onError: (error) => toast.error(errorText(error, t("markFailed"))),
    },
  })
  const items = queue.data?.pages.flatMap((page) => page.items) ?? []
  const unreadCount = queue.data?.pages[0]?.unreadCount ?? 0
  const target = notificationTargetHref(detail.data?.target)

  return (
    <section className="anha-shop-width min-h-[480px] space-y-5 py-8 text-[#252821]">
      <BackLink href="/">{common("backHome")}</BackLink>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          {t("title")}
          {unreadCount > 0 && (
            <span className="ml-3 align-middle text-sm font-medium text-[#247456]">
              {t("unreadCount", { count: unreadCount })}
            </span>
          )}
        </h1>
        <button
          type="button"
          disabled={markAll.isPending || !unreadCount}
          className={engageOutline}
          onClick={() => markAll.mutate()}
        >
          {markAll.isPending ? t("marking") : t("markAll")}
        </button>
      </div>
      <div role="group" aria-label={t("tabs")} className="flex gap-4">
        {([false, true] as const).map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={unread === value}
            className="border-b-2 border-transparent px-3 py-1.5 text-xs font-medium text-[#247456] aria-pressed:border-[#247456] aria-pressed:font-semibold"
            onClick={() => setUnread(value)}
          >
            {value ? t("unread") : t("all")}
          </button>
        ))}
      </div>
      <QueryStatus
        isPending={queue.isPending}
        error={queue.error}
        loading={t("loading")}
        retry={() => void queue.refetch()}
      />
      {queue.isSuccess && !items.length && (
        <p className="text-sm text-[#6b6863]">
          {unread ? t("emptyUnread") : t("emptyAll")}
        </p>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-[#ddd5cb] border-b border-[#ddd5cb]">
          {items.map((item) => {
            const Icon = TYPE_ICONS[item.type] ?? Bell
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="grid w-full grid-cols-[auto_1fr] items-start gap-3 px-2 py-4 text-left hover:bg-[#f3efe9] sm:grid-cols-[auto_1fr_auto]"
                  onClick={() => {
                    markOne.reset()
                    setSelected(item.id)
                  }}
                >
                  <span className="grid size-9 place-items-center rounded-full bg-[#e3efe8] text-[#247456]">
                    <Icon size={16} aria-hidden />
                  </span>
                  <span>
                    <strong className="block text-sm">{item.title}</strong>
                    <span className="mt-1 line-clamp-2 text-xs text-[#6b6863]">
                      {item.content}
                    </span>
                  </span>
                  <span className="col-start-2 flex items-center gap-2 text-[11px] text-[#6b6863] sm:col-start-auto">
                    <SentAt value={item.sentAt} />
                    {!item.read && (
                      <span
                        className="size-1.5 rounded-full bg-[#247456]"
                        role="img"
                        aria-label={t("unreadDot")}
                      />
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {queue.hasNextPage && (
        <div className="flex justify-center">
          <button
            type="button"
            className={engageOutline}
            disabled={queue.isFetchingNextPage}
            onClick={() => void queue.fetchNextPage()}
          >
            {queue.isFetchingNextPage ? common("loadingMore") : t("loadMore")}
          </button>
        </div>
      )}
      <Dialog
        open={selected !== undefined}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined)
        }}
      >
        <DialogContent className="bg-[#f9f6f2] text-[#252821]">
          <DialogTitle>{detail.data?.title ?? t("detailFallback")}</DialogTitle>
          <DialogDescription>
            {detail.data ? (
              <SentAt value={detail.data.sentAt} />
            ) : (
              t("detailDescription")
            )}
          </DialogDescription>
          <QueryStatus
            isPending={detail.isPending}
            error={detail.error}
            loading={t("loading")}
          />
          {detail.data && (
            <p className="text-sm whitespace-pre-wrap">{detail.data.content}</p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            {detail.data && !detail.data.read && (
              <button
                type="button"
                disabled={markOne.isPending}
                className="text-sm font-semibold text-[#247456] disabled:opacity-50"
                onClick={() =>
                  markOne.mutate({ notificationId: detail.data.id })
                }
              >
                {t("markRead")}
              </button>
            )}
            {target && (
              <Link
                href={target}
                className="text-sm font-semibold text-[#247456] underline"
              >
                {t("openTarget")}
              </Link>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
