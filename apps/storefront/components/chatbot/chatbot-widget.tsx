"use client"

import {
  useShopChatbotAsk,
  useShopConversationsListConversations,
  type ShopConversationsListConversationsQueryResult,
} from "@shared/api-client/shop"
import { productPath } from "@shared/ui/lib/public-refs"
import {
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  MessageCircle,
  Search,
  SendHorizontal,
  Trash2,
  X,
} from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"

import {
  conversationHref,
  initialOf,
  readEngageError,
} from "@/components/engage/engage-helpers"
import {
  backgroundImage,
  formatPriceRange,
  isDisplayableImage,
} from "@/components/shop/shop-helpers"
import type { ProductCard } from "@/components/shop/shop-types"
import { Link, usePathname } from "@/i18n/navigation"

import {
  KEEP_MESSAGES,
  MESSAGE_MAX,
  chatErrorKey,
  historyFor,
  parseStored,
  questionText,
  storageKey,
  type ChatErrorKey,
  type ChatMessage,
} from "./chatbot-helpers"
import { ChatMarkdown, stripChatMarkdown } from "./chatbot-markdown"

/**
 * Một câu hỏi có thể gọi Gemini vài lượt (viết lại câu hỏi, gọi công cụ), lâu
 * hơn mức 30 giây mặc định của axios; API giới hạn mỗi lượt 15 giây.
 */
const ASK_TIMEOUT_MS = 90_000

let sequence = 0
const nextId = () => `m${Date.now().toString(36)}${(sequence++).toString(36)}`
const now = () => new Date().toISOString()

type Filter = "all" | "unread"

/**
 * Hộp chat nổi ở góc phải dưới theo frame "Hộp chat · AI Chatbot" (C-054): nút
 * "Chat" đỏ bật/tắt, cột trái là danh sách cuộc trò chuyện với "AI Chatbot" ghim
 * đầu và các cửa hàng (mở trang tin nhắn), cột phải là cuộc trò chuyện với
 * chatbot. Chỉ người mua đã đăng nhập gửi được câu hỏi; cuộc trò chuyện giữ trong
 * sessionStorage theo tài khoản. Luôn hiện thông báo dùng Gemini API gói miễn phí.
 */
export function ChatbotWidget({ userId }: { userId: string | null }) {
  const t = useTranslations("chatbot")
  const panelId = useId()
  const [open, setOpen] = useState(false)
  // Màn hẹp chỉ hiện một cột: danh sách hoặc cuộc trò chuyện.
  const [showList, setShowList] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [error, setError] = useState<ChatErrorKey | null>(null)

  // Nạp cuộc trò chuyện đã lưu ở lần mở đầu tiên (khung đóng khi render trên máy chủ).
  const restored = useRef(false)

  useEffect(() => {
    if (!userId || !restored.current) return
    sessionStorage.setItem(storageKey(userId), JSON.stringify(messages))
  }, [userId, messages])

  const conversations = useShopConversationsListConversations(undefined, {
    query: { enabled: Boolean(userId), staleTime: 60_000, retry: false },
  })
  const shops = conversations.data?.items ?? []
  const unread = shops.reduce((sum, item) => sum + item.unreadCount, 0)

  function toggle() {
    if (!open && userId && !restored.current) {
      restored.current = true
      setMessages(parseStored(sessionStorage.getItem(storageKey(userId))))
    }
    setOpen(!open)
  }

  const ask = useShopChatbotAsk({
    request: { timeout: ASK_TIMEOUT_MS },
    mutation: {
      onSuccess: (reply) =>
        setMessages((current) =>
          [
            ...current,
            {
              id: nextId(),
              role: "model" as const,
              text: reply.reply,
              products: reply.products,
              at: now(),
            },
          ].slice(-KEEP_MESSAGES)
        ),
      onError: (failure) =>
        setError(chatErrorKey(readEngageError(failure).code)),
    },
  })

  function send(question: string) {
    const history = historyFor(messages)
    setError(null)
    setMessages((current) =>
      [
        ...current,
        {
          id: nextId(),
          role: "user" as const,
          text: question,
          products: [],
          at: now(),
        },
      ].slice(-KEEP_MESSAGES)
    )
    ask.mutate({
      data: history.length
        ? { message: question, history }
        : { message: question },
    })
  }

  const lastBotRaw = [...messages]
    .reverse()
    .find((message) => message.role === "model")?.text
  const lastBotText =
    lastBotRaw === undefined ? undefined : stripChatMarkdown(lastBotRaw)

  return (
    <div className="fixed right-3 bottom-3 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {open && (
        <section
          id={panelId}
          aria-label={t("title")}
          className="flex h-[min(728px,calc(100dvh-6.5rem))] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-[#ddd5cb] bg-[#f9f6f2] shadow-xl sm:w-[min(800px,calc(100vw-3rem))]"
        >
          <header className="flex h-[50px] shrink-0 items-center border-b border-[#ddd5cb] bg-[#fcfaf7] pr-3 pl-4">
            <h2 className="text-xl font-semibold text-[#bf351d]">
              {t("chat")}
            </h2>
          </header>
          <div className="flex min-h-0 flex-1">
            <ConversationList
              hidden={!showList}
              shops={userId ? shops : []}
              botPreview={lastBotText ?? t("botPreview")}
              onSelectBot={() => setShowList(false)}
            />
            <ChatbotThread
              hidden={showList}
              userId={userId}
              messages={messages}
              pending={ask.isPending}
              error={error}
              onBack={() => setShowList(true)}
              onSend={send}
              onClear={() => {
                setMessages([])
                setError(null)
              }}
            />
          </div>
        </section>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t("close") : t("open")}
        className="relative flex h-[60px] w-[147px] items-center justify-center gap-2.5 rounded-lg bg-[#bf351d] text-xl font-semibold text-white shadow-lg hover:bg-[#a82e18]"
      >
        {open ? (
          <X aria-hidden className="size-[26px]" strokeWidth={2.2} />
        ) : (
          <MessageCircle aria-hidden className="size-[26px]" />
        )}
        <span aria-hidden>{t("chat")}</span>
        {!open && unread > 0 && (
          <span className="absolute -top-2 -right-2 grid h-6 min-w-6 place-items-center rounded-full border border-white bg-[#bf351d] px-1.5 text-[13px] font-semibold">
            <span className="sr-only">{t("unread", { count: unread })}</span>
            <span aria-hidden>{unread > 99 ? "99+" : unread}</span>
          </span>
        )}
      </button>
    </div>
  )
}

type Shop = ShopConversationsListConversationsQueryResult["items"][number]

/** Cột trái: tìm theo tên, lọc chưa đọc; "AI Chatbot" luôn ghim đầu. */
function ConversationList({
  hidden,
  shops,
  botPreview,
  onSelectBot,
}: {
  hidden: boolean
  shops: Shop[]
  botPreview: string
  onSelectBot: () => void
}) {
  const t = useTranslations("chatbot")
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const keyword = search.trim().toLocaleLowerCase("vi")
  const matches = (name: string) =>
    !keyword || name.toLocaleLowerCase("vi").includes(keyword)
  const visibleShops = shops.filter(
    (item) =>
      matches(item.store.name) && (filter === "all" || item.unreadCount > 0)
  )

  return (
    <div
      className={`${hidden ? "hidden" : "flex"} w-full shrink-0 flex-col gap-2 border-r border-[#ddd5cb] bg-[#fcfaf7] px-3.5 pt-3.5 pb-3 md:flex md:w-[280px]`}
    >
      <div className="flex items-center gap-2.5">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-[7px] border border-[#ddd5cb] px-2 focus-within:border-[#247456]">
          <Search aria-hidden className="size-[18px] shrink-0 text-[#525c55]" />
          <span className="sr-only">{t("searchPlaceholder")}</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[#252e28] outline-none placeholder:text-[#6b746d]"
          />
        </label>
        <label className="relative flex items-center text-[13px] text-[#525c55]">
          <span className="sr-only">{t("filter")}</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as Filter)}
            className="appearance-none bg-transparent pr-5 outline-none"
          >
            <option value="all">{t("filterAll")}</option>
            <option value="unread">{t("filterUnread")}</option>
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-0 size-[18px]"
          />
        </label>
      </div>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {matches(t("botName")) && (
          <li>
            <button
              type="button"
              onClick={onSelectBot}
              aria-current="true"
              className="flex h-[66px] w-full items-center gap-2 rounded-[10px] bg-[#d3e8da] px-2 text-left"
            >
              <BotAvatar />
              <ConversationText name={t("botName")} preview={botPreview} />
            </button>
          </li>
        )}
        {visibleShops.map((item) => (
          <li key={item.conversationId}>
            <Link
              href={conversationHref(item.store.code)}
              className="flex h-[66px] items-center gap-2 rounded-[10px] px-2 hover:bg-[#f3efe9]"
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e9e1d6] bg-cover bg-center text-sm font-semibold text-[#247456]"
                style={
                  isDisplayableImage(item.store.imageUrl)
                    ? { backgroundImage: backgroundImage(item.store.imageUrl) }
                    : undefined
                }
              >
                {isDisplayableImage(item.store.imageUrl)
                  ? null
                  : initialOf(item.store.name)}
              </span>
              <ConversationText
                name={item.store.name}
                preview={item.lastMessage?.content ?? ""}
                unread={item.unreadCount}
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ConversationText({
  name,
  preview,
  unread = 0,
}: {
  name: string
  preview: string
  unread?: number
}) {
  const t = useTranslations("chatbot")
  return (
    <span className="grid min-w-0 flex-1 gap-1">
      <span className="flex items-center gap-2">
        <span className="truncate text-sm font-semibold text-[#202923]">
          {name}
        </span>
        {unread > 0 && (
          <span className="ml-auto rounded-full bg-[#bf351d] px-1.5 text-[11px] font-semibold text-white">
            <span className="sr-only">{t("unread", { count: unread })}</span>
            <span aria-hidden>{unread}</span>
          </span>
        )}
      </span>
      <span className="truncate text-xs text-[#5e675f]">{preview}</span>
    </span>
  )
}

function BotAvatar() {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e4efe7] text-[#245a43]"
    >
      <Bot className="size-[22px]" strokeWidth={1.6} />
    </span>
  )
}

/** Cột phải: cuộc trò chuyện với chatbot, ô soạn tin bo tròn và thông báo Gemini. */
function ChatbotThread({
  hidden,
  userId,
  messages,
  pending,
  error,
  onBack,
  onSend,
  onClear,
}: {
  hidden: boolean
  userId: string | null
  messages: ChatMessage[]
  pending: boolean
  error: ChatErrorKey | null
  onBack: () => void
  onSend: (question: string) => void
  onClear: () => void
}) {
  const t = useTranslations("chatbot")
  const pathname = usePathname()
  const [draft, setDraft] = useState("")
  const list = useRef<HTMLOListElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const question = questionText(draft)

  useEffect(() => {
    const element = list.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages.length, pending])

  useEffect(() => {
    input.current?.focus()
  }, [])

  function submit() {
    if (!question || pending) return
    setDraft("")
    onSend(question)
  }

  return (
    <div
      className={`${hidden ? "hidden" : "flex"} min-w-0 flex-1 flex-col gap-2 p-4 md:flex`}
    >
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-[#ddd5cb] pb-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={t("back")}
          className="grid size-[34px] place-items-center rounded-full text-[#222] hover:bg-[#f3efe9] md:hidden"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <h3 className="flex-1 text-lg font-semibold text-[#202923]">
          {t("botName")}
        </h3>
        {userId && messages.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            aria-label={t("clear")}
            title={t("clear")}
            className="grid size-[34px] place-items-center rounded-full text-[#525c55] hover:bg-[#f3efe9]"
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
      </div>

      <ol
        ref={list}
        aria-live="polite"
        className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-1"
      >
        <BotMessage text={t("welcome")} />
        {messages.map((message) =>
          message.role === "user" ? (
            <UserMessage key={message.id} message={message} />
          ) : (
            <BotMessage key={message.id} message={message} />
          )
        )}
        {pending && <BotMessage text={t("thinking")} muted />}
      </ol>

      {error && (
        <p role="alert" className="text-[13px] text-[#b42318]">
          {t(`errors.${error}`)}
        </p>
      )}

      <div className="shrink-0 space-y-2 border-t border-[#ddd5cb] pt-2">
        {userId ? (
          <form
            method="post"
            className="flex min-h-10 items-center rounded-[20px] border border-[#ddd5cb] pr-1 pl-3 focus-within:border-[#247456]"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <textarea
              ref={input}
              rows={1}
              value={draft}
              maxLength={MESSAGE_MAX}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault()
                  submit()
                }
              }}
              placeholder={t("placeholder")}
              aria-label={t("placeholder")}
              className="max-h-24 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[13px] text-[#252e28] outline-none placeholder:text-[#5e675f]"
            />
            <button
              type="submit"
              disabled={!question || pending}
              aria-label={t("send")}
              className="grid size-8 shrink-0 place-items-center rounded-full text-[#246247] hover:bg-[#e4efe7] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SendHorizontal aria-hidden className="size-[18px]" />
            </button>
          </form>
        ) : (
          <p className="rounded-[20px] border border-[#ddd5cb] px-3 py-2.5 text-[13px] text-[#5e675f]">
            <Link
              href={`/login?next=${encodeURIComponent(pathname)}`}
              className="font-semibold text-[#246247] hover:underline"
            >
              {t("login")}
            </Link>{" "}
            {t("loginHint")}
          </p>
        )}
        <p className="flex gap-1.5 text-[11px] leading-snug text-[#6b6863]">
          <Info aria-hidden className="mt-0.5 size-3 shrink-0" />
          {t("disclosure")}
        </p>
      </div>
    </div>
  )
}

function SentAt({ at, light }: { at?: string; light?: boolean }) {
  const format = useFormatter()
  if (!at) return null
  return (
    <time
      dateTime={at}
      className={`text-[10px] italic ${light ? "text-[#d4e4db]" : "text-[#646960]"}`}
    >
      {format.dateTime(new Date(at), { hour: "2-digit", minute: "2-digit" })}
    </time>
  )
}

function UserMessage({ message }: { message: ChatMessage }) {
  const t = useTranslations("chatbot")
  return (
    <li className="flex justify-end">
      <div className="grid max-w-[302px] gap-0.5 rounded-xl bg-[#246247] px-3 pt-[7px] pb-1.5 text-right">
        <p className="text-left text-[13px] whitespace-pre-wrap text-white">
          <span className="sr-only">{t("you")}: </span>
          {message.text}
        </p>
        <SentAt at={message.at} light />
      </div>
    </li>
  )
}

function BotMessage({
  message,
  text,
  muted,
}: {
  message?: ChatMessage
  text?: string
  muted?: boolean
}) {
  const t = useTranslations("chatbot")
  const products = message?.products ?? []
  return (
    <li className="flex items-start gap-[9px]">
      <BotAvatar />
      <div className="grid max-w-[302px] min-w-0 gap-[5px] rounded-xl bg-[#eee7de] px-[11px] pt-[7px] pb-1.5">
        <p
          className={`text-[13px] whitespace-pre-wrap ${muted ? "text-[#646960] italic" : "text-[#252e28]"}`}
        >
          <span className="sr-only">{t("assistant")}: </span>
          {message ? <ChatMarkdown text={message.text} /> : text}
        </p>
        {products.length > 0 && (
          <ul aria-label={t("suggestions")} className="grid gap-1.5">
            {products.map((product) => (
              <li key={product.productId}>
                <ProductLink product={product} />
              </li>
            ))}
          </ul>
        )}
        <SentAt at={message?.at} />
      </div>
    </li>
  )
}

function ProductLink({ product }: { product: ProductCard }) {
  const t = useTranslations("chatbot")
  const format = useFormatter()
  return (
    <Link
      href={productPath(product)}
      className="flex min-h-[88px] items-center gap-2.5 rounded-[10px] border border-[#ddd5cb] bg-[#fcfaf7] px-2 py-2 hover:border-[#246247]"
    >
      <span
        aria-hidden
        className="size-[72px] shrink-0 rounded-[7px] bg-[#ece5da] bg-cover bg-center"
        style={
          isDisplayableImage(product.image)
            ? { backgroundImage: backgroundImage(product.image) }
            : undefined
        }
      />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="line-clamp-1 text-sm font-semibold text-[#252e28]">
          {product.name}
        </span>
        <span className="line-clamp-1 text-[11px] text-[#5e675f]">
          {product.reviewCount > 0 && product.ratingAverage != null
            ? t("productMeta", {
                store: product.storeName,
                rating: format.number(product.ratingAverage, {
                  maximumFractionDigits: 1,
                }),
                count: product.reviewCount,
              })
            : product.storeName}
        </span>
        <span className="text-[13px] font-semibold text-[#246247]">
          {formatPriceRange(product.price, product.maxPrice)}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-[#246247]" />
    </Link>
  )
}
