"use client"

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import {
  getShopConversationsListConversationsQueryKey,
  getShopConversationsListMessagesQueryKey,
  shopConversationsListConversations,
  shopConversationsListMessages,
  useShopConversationsMarkConversationRead,
  useShopConversationsSendMessage,
  type ShopConversationsListConversationsQueryResult,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import * as shop from "@shared/api-contract/shop"
import { ChevronLeft, Mail, Search, SendHorizontal } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { safeImageUrl } from "@/components/commerce/commerce-helpers"
import { useRouter } from "@/i18n/navigation"

import {
  chronological,
  conversationHref,
  initialOf,
  validText,
} from "./engage-helpers"
import {
  engageField,
  formatDateTime,
  QueryStatus,
  useEngageErrorText,
} from "./engage-ui"

type Conversation =
  ShopConversationsListConversationsQueryResult["items"][number]

const CONTENT_MAX = shop.shopConversationsSendMessageBodyContentMax
const POLL_MS = 15_000

function conversationsKey(unread: boolean) {
  return [
    ...getShopConversationsListConversationsQueryKey(
      unread ? { unread: true } : {}
    ),
    "infinite",
  ]
}

/**
 * Trang tin nhắn người mua theo khung chat-noi-nguoi-mua: danh sách hội thoại
 * (lọc chưa đọc, tìm theo tên) và luồng tin của hội thoại đang chọn. Hội thoại
 * được chọn theo mã gian hàng trên URL (`?shop=`), không theo id hội thoại.
 */
export function MessagesView({
  initialStoreCode,
}: {
  initialStoreCode?: string
}) {
  const t = useTranslations("engage.messages")
  const router = useRouter()
  const [selected, setSelected] = useState(initialStoreCode?.toUpperCase())
  const [unread, setUnread] = useState(false)
  const [search, setSearch] = useState("")
  const list = useInfiniteQuery({
    queryKey: conversationsKey(unread),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      shopConversationsListConversations(
        {
          ...(unread ? { unread: true } : {}),
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        undefined,
        signal
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
    refetchInterval: POLL_MS,
  })
  const conversations = list.data?.pages.flatMap((page) => page.items) ?? []
  const keyword = search.trim().toLocaleLowerCase("vi")
  const visible = keyword
    ? conversations.filter((item) =>
        item.store.name.toLocaleLowerCase("vi").includes(keyword)
      )
    : conversations
  const active = conversations.find((item) => item.store.code === selected)
  // Mã gian hàng trên URL chưa khớp hội thoại nào (sau khi tải) thì về danh sách.
  const showThread = Boolean(active || (selected && list.isPending))
  const unreadTotal = list.data?.pages[0]?.unreadConversationCount ?? 0

  function select(storeCode: string | undefined) {
    setSelected(storeCode)
    router.replace(storeCode ? conversationHref(storeCode) : "/messages", {
      scroll: false,
    })
  }

  return (
    <section className="anha-shop-width space-y-4 py-8 text-[#252821]">
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {t("title")}
        {unreadTotal > 0 && (
          <span className="ml-3 align-middle text-sm font-medium text-[#247456]">
            {t("unreadConversations", { count: unreadTotal })}
          </span>
        )}
      </h1>
      <div className="grid min-h-[560px] overflow-hidden rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] md:grid-cols-[300px_1fr]">
        <aside
          className={`flex flex-col border-[#d8ccbe] md:border-r ${showThread ? "hidden md:flex" : "flex"}`}
        >
          <div className="flex items-center gap-2 p-3">
            <label className="relative flex-1">
              <span className="sr-only">{t("search")}</span>
              <Search
                size={14}
                aria-hidden
                className="absolute top-1/2 left-2.5 -translate-y-1/2 text-[#8a857d]"
              />
              <input
                type="search"
                value={search}
                placeholder={t("search")}
                className={`${engageField} h-8 py-1 pl-8 text-xs`}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label className="sr-only" htmlFor="conversation-filter">
              {t("filter")}
            </label>
            <AnhaSelect
              id="conversation-filter"
              value={unread ? "unread" : "all"}
              className="h-8 w-auto border-transparent bg-transparent px-2 text-xs"
              onValueChange={(next) => setUnread(next === "unread")}
              options={[
                { value: "all", label: t("all") },
                { value: "unread", label: t("unread") },
              ]}
            />
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
            <QueryStatus
              isPending={list.isPending}
              error={list.error}
              loading={t("loadingConversations")}
              retry={() => void list.refetch()}
            />
            {list.isSuccess && !visible.length && (
              <p className="px-2 py-4 text-xs text-[#6b6863]">
                {keyword
                  ? t("noMatch")
                  : unread
                    ? t("emptyUnread")
                    : t("empty")}
              </p>
            )}
            <ul className="space-y-1">
              {visible.map((item) => (
                <li key={item.conversationId}>
                  <ConversationRow
                    item={item}
                    active={item.store.code === selected}
                    onSelect={() => select(item.store.code)}
                  />
                </li>
              ))}
            </ul>
            {list.hasNextPage && (
              <button
                type="button"
                disabled={list.isFetchingNextPage}
                className="w-full py-2 text-xs font-semibold text-[#247456] disabled:opacity-50"
                onClick={() => void list.fetchNextPage()}
              >
                {list.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
              </button>
            )}
          </div>
        </aside>
        <div
          className={`min-w-0 ${showThread ? "flex" : "hidden md:flex"} flex-col`}
        >
          {active ? (
            <Thread
              key={active.conversationId}
              conversationId={active.conversationId}
              conversation={active}
              onBack={() => select(undefined)}
            />
          ) : showThread ? (
            <p role="status" className="m-auto p-8 text-sm text-[#6b6863]">
              {t("loadingConversations")}
            </p>
          ) : (
            <div className="m-auto grid place-items-center gap-2 p-8 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-[#e3efe8] text-[#247456]">
                <Mail size={18} aria-hidden />
              </span>
              <strong className="text-sm">{t("emptyThreadTitle")}</strong>
              <p className="text-xs text-[#6b6863]">{t("emptyThreadHint")}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Avatar({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  const url = safeImageUrl(imageUrl)
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-full bg-[#e3efe8] bg-cover bg-center text-xs font-semibold text-[#247456]"
      style={url ? { backgroundImage: `url(${JSON.stringify(url)})` } : {}}
    >
      {url ? null : initialOf(name)}
    </span>
  )
}

function ConversationRow({
  item,
  active,
  onSelect,
}: {
  item: Conversation
  active: boolean
  onSelect: () => void
}) {
  const t = useTranslations("engage.messages")
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      className="flex w-full items-center gap-2.5 rounded-md px-2 py-2.5 text-left hover:bg-[#f3efe9] aria-[current=true]:bg-[#d7ebe1]"
      onClick={onSelect}
    >
      <Avatar name={item.store.name} imageUrl={item.store.imageUrl} />
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-xs">{item.store.name}</strong>
        <span className="block truncate text-[11px] text-[#6b6863]">
          {item.lastMessage
            ? item.lastMessage.sender === "NguoiMua"
              ? t("youPrefix", { content: item.lastMessage.content })
              : item.lastMessage.content
            : t("noMessages")}
        </span>
      </span>
      {item.unreadCount > 0 && (
        <span
          aria-label={t("unreadBadge", { count: item.unreadCount })}
          className="grid min-w-5 place-items-center rounded-full bg-[#b42318] px-1.5 text-[10px] font-semibold text-white"
        >
          {item.unreadCount}
        </span>
      )}
    </button>
  )
}

function Thread({
  conversationId,
  conversation,
  onBack,
}: {
  conversationId: string
  conversation?: Conversation
  onBack: () => void
}) {
  const t = useTranslations("engage.messages")
  const locale = useLocale()
  const errorText = useEngageErrorText()
  const client = useQueryClient()
  const [draft, setDraft] = useState("")
  const bottom = useRef<HTMLDivElement>(null)
  const messagesKey = [
    ...getShopConversationsListMessagesQueryKey(conversationId),
    "infinite",
  ]
  const thread = useInfiniteQuery({
    queryKey: messagesKey,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      shopConversationsListMessages(
        conversationId,
        pageParam ? { cursor: pageParam } : {},
        undefined,
        signal
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
    refetchInterval: POLL_MS,
  })
  const refreshConversations = () =>
    client.invalidateQueries({
      queryKey: getShopConversationsListConversationsQueryKey(),
    })
  const markRead = useShopConversationsMarkConversationRead({
    mutation: { onSuccess: () => refreshConversations() },
  })
  const send = useShopConversationsSendMessage({
    mutation: {
      onSuccess: async () => {
        setDraft("")
        await Promise.all([
          client.invalidateQueries({
            queryKey: getShopConversationsListMessagesQueryKey(conversationId),
          }),
          refreshConversations(),
        ])
      },
      onError: (error) => toast.error(errorText(error, t("sendFailed"))),
    },
  })
  const messages = chronological(thread.data?.pages ?? [])
  const latestId = messages.at(-1)?.messageId
  const unreadFromStore = messages.some(
    (message) => message.sender === "CuaHang" && !message.read
  )
  const markReadMutate = markRead.mutate
  const markedFor = useRef<string>(undefined)

  // Đánh dấu đã đọc bằng POST khi mở hội thoại có tin chưa đọc (R-06); mỗi tin
  // mới nhất chỉ thử một lần để lỗi không gây vòng gọi lặp.
  useEffect(() => {
    if (!unreadFromStore || !latestId || markedFor.current === latestId) return
    markedFor.current = latestId
    markReadMutate({ conversationId })
  }, [conversationId, unreadFromStore, latestId, markReadMutate])

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" })
  }, [latestId])

  const canSend = validText(draft, CONTENT_MAX) && !send.isPending
  const name = conversation?.store.name ?? t("store")

  return (
    <div className="flex min-h-[560px] flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-[#d8ccbe] px-4 py-3">
        <button
          type="button"
          aria-label={t("back")}
          className="grid size-7 place-items-center rounded-full text-[#6b6863] hover:bg-[#f3efe9]"
          onClick={onBack}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <h2 className="text-sm font-semibold">{name}</h2>
      </header>
      <div
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        {thread.hasNextPage && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={thread.isFetchingNextPage}
              className="text-xs font-semibold text-[#247456] disabled:opacity-50"
              onClick={() => void thread.fetchNextPage()}
            >
              {thread.isFetchingNextPage ? t("loadingMore") : t("older")}
            </button>
          </div>
        )}
        <QueryStatus
          isPending={thread.isPending}
          error={thread.error}
          loading={t("loadingMessages")}
          retry={() => void thread.refetch()}
        />
        {thread.isSuccess && !messages.length && (
          <p className="text-center text-xs text-[#6b6863]">{t("startHint")}</p>
        )}
        <ol className="space-y-3">
          {messages.map((message) => {
            const mine = message.sender === "NguoiMua"
            return (
              <li
                key={message.messageId}
                className={`flex items-end gap-2 ${mine ? "justify-end" : ""}`}
              >
                {!mine && (
                  <Avatar
                    name={name}
                    imageUrl={conversation?.store.imageUrl ?? null}
                  />
                )}
                <div
                  className={`max-w-[75%] rounded-lg px-3 py-2 text-xs ${
                    mine
                      ? "bg-[#247456] text-white"
                      : "bg-[#efe8de] text-[#252821]"
                  }`}
                >
                  {message.automatic && (
                    <span className="mb-0.5 block text-[10px] font-semibold opacity-80">
                      {t("automatic")}
                    </span>
                  )}
                  <p className="whitespace-pre-wrap">{message.content}</p>
                  <time
                    dateTime={message.sentAt}
                    className="mt-1 block text-right text-[10px] opacity-70"
                  >
                    {formatDateTime(message.sentAt, locale)}
                  </time>
                </div>
              </li>
            )
          })}
        </ol>
        <div ref={bottom} />
      </div>
      <form
        method="post"
        className="border-t border-[#d8ccbe] p-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canSend) return
          send.mutate({ conversationId, data: { content: draft.trim() } })
        }}
      >
        <div className="flex items-center gap-2 rounded-full border border-[#d8ccbe] bg-[#f9f6f2] px-3">
          <label htmlFor="message-draft" className="sr-only">
            {t("draft")}
          </label>
          <input
            id="message-draft"
            value={draft}
            maxLength={CONTENT_MAX}
            disabled={send.isPending || thread.isError}
            placeholder={t("draft")}
            autoComplete="off"
            className="h-9 flex-1 bg-transparent text-xs focus-visible:outline-none"
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            aria-label={t("send")}
            disabled={!canSend || thread.isError}
            className="grid size-7 place-items-center rounded-full text-[#247456] disabled:opacity-40"
          >
            <SendHorizontal size={14} aria-hidden />
          </button>
        </div>
      </form>
    </div>
  )
}
