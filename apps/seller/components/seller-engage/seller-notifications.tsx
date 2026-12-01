"use client"

import {
  getSellerNotificationsGetSellerNotificationQueryKey,
  getSellerNotificationsListSellerNotificationsQueryKey,
  useSellerNotificationsGetSellerNotification,
  useSellerNotificationsListSellerNotifications,
  useSellerNotificationsMarkAllSellerNotificationsRead,
  useSellerNotificationsMarkSellerNotificationRead,
} from "@shared/api-client/shop"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { sellerHref } from "@/components/seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
} from "@/components/seller/seller-ui"
import { Link } from "@/i18n/navigation"

import {
  notificationTypeTone,
  sellerNotificationHref,
} from "./seller-engage-helpers"
import {
  EngageLoading,
  EngagePager,
  FilterPills,
  formatDateTime,
  useCursorStack,
} from "./seller-engage-ui"

const PAGE_SIZE = 20

function useRefreshNotifications() {
  const client = useQueryClient()
  // Prefix không kèm params: làm mới danh sách và badge chưa đọc ở header.
  return () =>
    client.invalidateQueries({
      queryKey: getSellerNotificationsListSellerNotificationsQueryKey(),
    })
}

/** S-038/S-040: thông báo của tài khoản người bán, lọc chưa đọc và cửa hàng. */
export function SellerNotifications({ storeId }: { storeId?: string }) {
  const t = useTranslations("sellerEngage.notifications")
  const locale = useLocale()
  const errorText = useSellerMutationErrorMessage()
  const refresh = useRefreshNotifications()
  const pager = useCursorStack()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [storeOnly, setStoreOnly] = useState(false)
  const query = useSellerNotificationsListSellerNotifications(
    {
      limit: PAGE_SIZE,
      ...(pager.cursor ? { cursor: pager.cursor } : {}),
      ...(unreadOnly ? { read: false } : {}),
      ...(storeOnly && storeId ? { storeId } : {}),
    },
    { query: { retry: false, placeholderData: keepPreviousData } }
  )
  const markOne = useSellerNotificationsMarkSellerNotificationRead({
    mutation: {
      onSuccess: () => refresh(),
      onError: (error) => toast.error(errorText(error, t("markReadFailed"))),
    },
  })
  const markAll = useSellerNotificationsMarkAllSellerNotificationsRead({
    mutation: {
      onSuccess: async (data) => {
        toast.success(t("readAllDone", { count: data.updatedCount }))
        await refresh()
      },
      onError: (error) => toast.error(errorText(error, t("readAllFailed"))),
    },
  })
  const data = query.data
  const items = data?.items ?? []

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={
          <>
            {t("title")}
            {data && data.unreadCount > 0 && (
              <span className="ml-3 align-middle">
                <SellerBadge tone="amber">
                  {t("unreadCount", { count: data.unreadCount })}
                </SellerBadge>
              </span>
            )}
          </>
        }
        description={t("description")}
        actions={
          <button
            type="button"
            className={sellerButton.outline}
            disabled={!data || data.unreadCount === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            {t("readAll")}
          </button>
        }
      />
      <div className="flex flex-wrap gap-4">
        <FilterPills
          label={t("filter")}
          value={unreadOnly ? "unread" : "all"}
          options={[
            { value: "all", label: t("all") },
            { value: "unread", label: t("unread") },
          ]}
          onChange={(value) => {
            pager.reset()
            setUnreadOnly(value === "unread")
          }}
        />
        {storeId && (
          <FilterPills
            label={t("scope")}
            value={storeOnly ? "store" : "all"}
            options={[
              { value: "all", label: t("scopeAll") },
              { value: "store", label: t("scopeStore") },
            ]}
            onChange={(value) => {
              pager.reset()
              setStoreOnly(value === "store")
            }}
          />
        )}
      </div>
      {query.isPending ? (
        <EngageLoading />
      ) : query.isError && !data ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : data ? (
        <>
          {query.isError && (
            <SellerQueryError
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          )}
          {items.length ? (
            <ul className="space-y-3" aria-busy={query.isFetching}>
              {items.map((item) => (
                <SellerCard
                  key={item.id}
                  as="li"
                  className={item.read ? "" : "ring-1 ring-[#65be9c]"}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <SellerBadge tone={notificationTypeTone(item.type)}>
                          {t(`types.${item.type}`)}
                        </SellerBadge>
                        {!item.read && (
                          <SellerBadge tone="amber">
                            {t("unreadDot")}
                          </SellerBadge>
                        )}
                      </div>
                      <Link
                        href={{
                          pathname: `/notifications/${item.id}`,
                          query: storeId ? { store: storeId } : undefined,
                        }}
                        className={`block text-[#252821] hover:text-[#247456] hover:underline ${item.read ? "font-medium" : "font-bold"}`}
                      >
                        {item.title}
                      </Link>
                      <p className="line-clamp-2 text-sm text-[#6b6863]">
                        {item.content}
                      </p>
                      <p className="text-xs text-[#6b6863]">
                        {formatDateTime(item.sentAt, locale)}
                        {item.storeId &&
                          ` · ${t("storeLevel", { id: item.storeId })}`}
                      </p>
                    </div>
                    {!item.read && (
                      <button
                        type="button"
                        className={sellerButton.small}
                        disabled={markOne.isPending}
                        onClick={() =>
                          markOne.mutate({ notificationId: item.id })
                        }
                      >
                        {t("markRead")}
                      </button>
                    )}
                  </div>
                </SellerCard>
              ))}
            </ul>
          ) : (
            <SellerNotice>
              {unreadOnly ? t("emptyUnread") : t("empty")}
            </SellerNotice>
          )}
          <EngagePager
            summary={t("count", { count: items.length })}
            pager={pager}
            nextCursor={data.nextCursor}
            disabled={query.isFetching}
          />
        </>
      ) : null}
    </section>
  )
}

/** S-039: chi tiết thông báo; GET không đổi trạng thái, POST đánh dấu đã đọc (R-06). */
export function SellerNotificationDetail({
  notificationId,
  storeId,
}: {
  notificationId: string
  storeId?: string
}) {
  const t = useTranslations("sellerEngage.notifications")
  const locale = useLocale()
  const client = useQueryClient()
  const refresh = useRefreshNotifications()
  const query = useSellerNotificationsGetSellerNotification(notificationId, {
    query: { retry: false },
  })
  const markRead = useSellerNotificationsMarkSellerNotificationRead({
    mutation: {
      onSuccess: async (data) => {
        client.setQueryData(
          getSellerNotificationsGetSellerNotificationQueryKey(notificationId),
          data
        )
        await refresh()
      },
    },
  })
  const data = query.data
  const markReadMutate = markRead.mutate
  const attempted = useRef(false)

  // Mở chi tiết thông báo chưa đọc thì đánh dấu một lần; lỗi không gọi lặp.
  useEffect(() => {
    if (!data || data.read || attempted.current) return
    attempted.current = true
    markReadMutate({ notificationId })
  }, [data, notificationId, markReadMutate])

  const href = data ? sellerNotificationHref(data.target, data.storeId) : null

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/notifications", storeId)}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t("backList")}
      </Link>
      {query.isPending ? (
        <EngageLoading />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <SellerCard className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <SellerBadge tone={notificationTypeTone(query.data.type)}>
              {t(`types.${query.data.type}`)}
            </SellerBadge>
            <SellerBadge tone={query.data.read ? "neutral" : "amber"}>
              {query.data.read ? t("read") : t("unreadDot")}
            </SellerBadge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#252821]">
            {query.data.title}
          </h1>
          <p className="text-xs text-[#6b6863]">
            {t("sentAt", { date: formatDateTime(query.data.sentAt, locale) })}
            {" · "}
            {query.data.storeId
              ? t("storeLevel", { id: query.data.storeId })
              : t("accountLevel")}
          </p>
          <p className="text-sm whitespace-pre-wrap text-[#252821]">
            {query.data.content}
          </p>
          {href ? (
            <Link href={href} className={sellerButton.primary}>
              {t("openTarget")}
            </Link>
          ) : (
            <p className="text-sm text-[#6b6863]">{t("noTarget")}</p>
          )}
        </SellerCard>
      )}
    </section>
  )
}
