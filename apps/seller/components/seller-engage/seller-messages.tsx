"use client"

import {
  getSellerConversationsListSellerConversationsQueryKey,
  getSellerConversationsListSellerMessagesQueryKey,
  sellerConversationsListSellerConversations,
  sellerConversationsListSellerMessages,
  useSellerConversationsMarkSellerConversationRead,
  useSellerConversationsSendSellerMessage,
  type SellerConversationsListSellerConversationsQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, Mail, Search, SendHorizontal } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import {
  chronological,
  initialOf,
  validText,
} from "@/components/seller-engage/engage-helpers"
import { getSellerErrorInfo } from "@/components/seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerPageHeader,
  sellerField,
} from "@/components/seller/seller-ui"
import { useRouter } from "@/i18n/navigation"

import { AutoReplyPanel } from "./seller-auto-reply"
import { messagesQuery, responseRateTone } from "./seller-engage-helpers"
import { EngageLoading, formatDateTime } from "./seller-engage-ui"

type Conversation =
  SellerConversationsListSellerConversationsQueryResult["items"][number]

const CONTENT_MAX = shop.sellerConversationsSendSellerMessageBodyContentMax
const POLL_MS = 15_000

/** Không lặp gọi khi API trả lỗi (vd. 404 chưa mở). */
const pollUnlessError = (query: { state: { status: string } }) =>
  query.state.status === "error" ? false : POLL_MS

/**
 * S-034–S-037: hội thoại của gian hàng (chưa đọc, tỷ lệ phản hồi R-02), luồng
 * tin, gửi tin, đánh dấu đã đọc và cấu hình trả lời tự động.
 */
export function SellerMessages({
  storeId,
  initialConversationId,
}: {
  storeId: string
  initialConversationId?: string
}) {
  const t = useTranslations("sellerEngage.messages")
  const router = useRouter()
  const [selected, setSelected] = useState(initialConversationId)
  const [unread, setUnread] = useState(false)
  const [search, setSearch] = useState("")
  const params = unread ? { unread: true } : {}
  const list = useInfiniteQuery({
    queryKey: [
      ...getSellerConversationsListSellerConversationsQueryKey(storeId, params),
      "infinite",
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      sellerConversationsListSellerConversations(
        storeId,
        { ...params, ...(pageParam ? { cursor: pageParam } : {}) },
        undefined,
        signal
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
    refetchInterval: pollUnlessError,
  })
  const conversations = list.data?.pages.flatMap((page) => page.items) ?? []
  const keyword = search.trim().toLocaleLowerCase("vi")
  const visible = keyword
    ? conversations.filter((item) =>
        item.buyer.name.toLocaleLowerCase("vi").includes(keyword)
      )
    : conversations
  const active = conversations.find((item) => item.conversationId === selected)
  const firstPage = list.data?.pages[0]
  const unreadTotal = firstPage?.unreadConversationCount ?? 0

  function select(id: string | undefined) {
    setSelected(id)
    router.replace(
      { pathname: "/messages", query: messagesQuery(id) },
      { scroll: false }
    )
  }

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
        actions={
          firstPage && (
            <div className="flex flex-wrap items-center gap-2">
              {unreadTotal > 0 && (
                <SellerBadge tone="amber">
                  {t("unreadConversations", { count: unreadTotal })}
                </SellerBadge>
              )}
              <span title={t("responseRateHint")}>
                <SellerBadge tone={responseRateTone(firstPage.responseRate)}>
                  {firstPage.responseRate === null
                    ? t("responseRateNone")
                    : t("responseRate", { rate: firstPage.responseRate })}
                </SellerBadge>
              </span>
            </div>
          )
        }
      />
      {list.isError && !list.data ? (
        <SellerQueryError
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <div className="grid min-h-[560px] overflow-hidden rounded-lg bg-[#f3efe9] md:grid-cols-[300px_1fr]">
          <aside
            aria-label={t("title")}
            className={`flex-col border-[#e2d8cb] md:flex md:border-r ${selected ? "hidden" : "flex"}`}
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
                  className={`${sellerField.input} h-9 pl-8`}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label className="sr-only" htmlFor="seller-conversation-filter">
                {t("filter")}
              </label>
              <AnhaSelect
                id="seller-conversation-filter"
                value={unread ? "unread" : "all"}
                className="h-9 w-auto shrink-0 border-transparent bg-transparent px-2 text-sm text-[#252821]"
                onValueChange={(value) => setUnread(value === "unread")}
                options={[
                  { value: "all", label: t("all") },
                  { value: "unread", label: t("unread") },
                ]}
              />
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
              {list.isPending && (
                <EngageLoading label={t("loadingConversations")} />
              )}
              {list.isSuccess && !visible.length && (
                <p className="px-2 py-4 text-sm text-[#6b6863]">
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
                      active={item.conversationId === selected}
                      onSelect={() => select(item.conversationId)}
                    />
                  </li>
                ))}
              </ul>
              {list.hasNextPage && (
                <button
                  type="button"
                  disabled={list.isFetchingNextPage}
                  className="w-full py-2 text-sm font-semibold text-[#247456] disabled:opacity-50"
                  onClick={() => void list.fetchNextPage()}
                >
                  {list.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
                </button>
              )}
            </div>
          </aside>
          <div
            className={`min-w-0 flex-col bg-[#fbf8f3] md:flex ${selected ? "flex" : "hidden"}`}
          >
            {selected ? (
              <Thread
                key={selected}
                storeId={storeId}
                conversationId={selected}
                conversation={active}
                onBack={() => select(undefined)}
              />
            ) : (
              <div className="m-auto grid place-items-center gap-2 p-8 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-[#e8f3ee] text-[#247456]">
                  <Mail size={18} aria-hidden />
                </span>
                <strong className="text-sm">{t("emptyThreadTitle")}</strong>
                <p className="text-sm text-[#6b6863]">{t("emptyThreadHint")}</p>
              </div>
            )}
          </div>
        </div>
      )}
      <AutoReplyPanel storeId={storeId} />
    </section>
  )
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-full bg-[#c9a27c] text-sm font-semibold text-white"
    >
      {initialOf(name)}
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
  const t = useTranslations("sellerEngage.messages")
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      className="flex w-full items-center gap-2.5 rounded-md px-2 py-2.5 text-left hover:bg-[#fbf8f3] aria-[current=true]:bg-[#d7ebe1]"
      onClick={onSelect}
    >
      <Avatar name={item.buyer.name} />
      <span className="min-w-0 flex-1">
        <strong
          className={`block truncate text-sm ${item.unreadCount > 0 ? "font-bold" : "font-semibold"}`}
        >
          {item.buyer.name}
        </strong>
        <span className="block truncate text-xs text-[#6b6863]">
          {item.lastMessage
            ? item.lastMessage.sender === "CuaHang"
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
  storeId,
  conversationId,
  conversation,
  onBack,
}: {
  storeId: string
  conversationId: string
  conversation?: Conversation
  onBack: () => void
}) {
  const t = useTranslations("sellerEngage.messages")
  const locale = useLocale()
  const errorText = useSellerMutationErrorMessage()
  const client = useQueryClient()
  const [draft, setDraft] = useState("")
  const bottom = useRef<HTMLDivElement>(null)
  const thread = useInfiniteQuery({
    queryKey: [
      ...getSellerConversationsListSellerMessagesQueryKey(
        storeId,
        conversationId
      ),
      "infinite",
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      sellerConversationsListSellerMessages(
        storeId,
        conversationId,
        pageParam ? { cursor: pageParam } : {},
        undefined,
        signal
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
    refetchInterval: pollUnlessError,
  })
  // Prefix không kèm params để làm mới cả badge chưa đọc ở header.
  const refreshConversations = () =>
    client.invalidateQueries({
      queryKey: getSellerConversationsListSellerConversationsQueryKey(storeId),
    })
  const markRead = useSellerConversationsMarkSellerConversationRead({
    mutation: {
      onSuccess: () => refreshConversations(),
      onError: (error) => toast.error(errorText(error, t("markReadFailed"))),
    },
  })
  const send = useSellerConversationsSendSellerMessage({
    mutation: {
      onSuccess: async () => {
        setDraft("")
        await Promise.all([
          client.invalidateQueries({
            queryKey: getSellerConversationsListSellerMessagesQueryKey(
              storeId,
              conversationId
            ),
          }),
          refreshConversations(),
        ])
      },
      onError: (error) =>
        toast.error(
          getSellerErrorInfo(error).status === 409
            ? t("storeLocked")
            : errorText(error, t("sendFailed"))
        ),
    },
  })
  const messages = chronological(thread.data?.pages ?? [])
  const latestId = messages.at(-1)?.messageId
  const unreadFromBuyer = messages.some(
    (message) => message.sender === "NguoiMua" && !message.read
  )
  const markReadMutate = markRead.mutate
  const markedFor = useRef<string>(undefined)

  // GET không đổi trạng thái đọc (R-06); POST đánh dấu khi mở hội thoại có tin
  // chưa đọc, mỗi tin mới nhất chỉ thử một lần để lỗi không gây gọi lặp.
  useEffect(() => {
    if (!unreadFromBuyer || !latestId || markedFor.current === latestId) return
    markedFor.current = latestId
    markReadMutate({ storeId, conversationId })
  }, [storeId, conversationId, unreadFromBuyer, latestId, markReadMutate])

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "end" })
  }, [latestId])

  const canSend = validText(draft, CONTENT_MAX) && !send.isPending
  const name = conversation?.buyer.name ?? t("buyer")

  return (
    <div className="flex min-h-[560px] flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-[#e2d8cb] px-4 py-3">
        <button
          type="button"
          aria-label={t("back")}
          className="grid size-8 place-items-center rounded-full text-[#6b6863] hover:bg-[#f3efe9] md:hidden"
          onClick={onBack}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <Avatar name={name} />
        <h2 className="flex-1 text-sm font-semibold">{name}</h2>
        {unreadFromBuyer && (
          <button
            type="button"
            disabled={markRead.isPending}
            className="text-xs font-semibold text-[#247456] disabled:opacity-50"
            onClick={() => markRead.mutate({ storeId, conversationId })}
          >
            {t("markRead")}
          </button>
        )}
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
        {thread.isPending && <EngageLoading label={t("loadingMessages")} />}
        {thread.isError && (
          <SellerQueryError
            error={thread.error}
            onRetry={() => void thread.refetch()}
          />
        )}
        {thread.isSuccess && !messages.length && (
          <p className="text-center text-sm text-[#6b6863]">{t("startHint")}</p>
        )}
        <ol className="space-y-3">
          {messages.map((message) => {
            const mine = message.sender === "CuaHang"
            return (
              <li
                key={message.messageId}
                className={`flex items-end gap-2 ${mine ? "justify-end" : ""}`}
              >
                <div
                  className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                    mine
                      ? "bg-[#247456] text-white"
                      : "bg-[#efe8de] text-[#252821]"
                  }`}
                >
                  {message.automatic && (
                    <span className="mb-0.5 block text-[11px] font-semibold opacity-80">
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
        className="border-t border-[#e2d8cb] p-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canSend) return
          send.mutate({
            storeId,
            conversationId,
            data: { content: draft.trim() },
          })
        }}
      >
        <div className="flex items-center gap-2 rounded-full border border-[#d8ccbe] bg-white px-3">
          <label htmlFor="seller-message-draft" className="sr-only">
            {t("draft")}
          </label>
          <input
            id="seller-message-draft"
            value={draft}
            maxLength={CONTENT_MAX}
            disabled={send.isPending || thread.isError}
            placeholder={t("draft")}
            autoComplete="off"
            className="h-10 flex-1 bg-transparent text-sm focus-visible:outline-none"
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            aria-label={t("send")}
            disabled={!canSend || thread.isError}
            className="grid size-8 place-items-center rounded-full bg-[#65be9c] text-[#163a2d] disabled:opacity-40"
          >
            <SendHorizontal size={15} aria-hidden />
          </button>
        </div>
      </form>
    </div>
  )
}
