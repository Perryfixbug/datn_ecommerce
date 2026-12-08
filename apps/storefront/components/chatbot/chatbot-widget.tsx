"use client"

import { useShopChatbotAsk } from "@shared/api-client/shop"
import { productPath } from "@shared/ui/lib/public-refs"
import { Bot, Info, Send, Trash2, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"

import { readEngageError } from "@/components/engage/engage-helpers"
import {
  backgroundImage,
  formatPriceRange,
  isDisplayableImage,
} from "@/components/shop/shop-helpers"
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

let sequence = 0
const nextId = () => `m${Date.now().toString(36)}${(sequence++).toString(36)}`

/**
 * Khung chatbot nổi ở góc phải dưới (C-054). Chỉ người mua đã đăng nhập gửi được câu
 * hỏi; cuộc trò chuyện giữ trong sessionStorage theo tài khoản để không mất khi chuyển
 * trang, đóng tab là xóa. Luôn hiện thông báo về việc dùng Gemini API gói miễn phí.
 */
export function ChatbotWidget({ userId }: { userId: string | null }) {
  const t = useTranslations("chatbot")
  const pathname = usePathname()
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState("")
  const [error, setError] = useState<ChatErrorKey | null>(null)
  const list = useRef<HTMLOListElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  // Nạp cuộc trò chuyện đã lưu ở lần mở đầu tiên (khung đóng khi render trên máy chủ).
  const restored = useRef(false)

  useEffect(() => {
    if (!userId || !restored.current) return
    sessionStorage.setItem(storageKey(userId), JSON.stringify(messages))
  }, [userId, messages])

  function toggle() {
    if (!open && userId && !restored.current) {
      restored.current = true
      setMessages(parseStored(sessionStorage.getItem(storageKey(userId))))
    }
    setOpen(!open)
  }

  const ask = useShopChatbotAsk({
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
            },
          ].slice(-KEEP_MESSAGES)
        ),
      onError: (failure) =>
        setError(chatErrorKey(readEngageError(failure).code)),
    },
  })

  useEffect(() => {
    const element = list.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages.length, ask.isPending, open])

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  const question = questionText(draft)

  function submit() {
    if (!question || ask.isPending) return
    const history = historyFor(messages)
    setError(null)
    setDraft("")
    setMessages((current) =>
      [
        ...current,
        { id: nextId(), role: "user" as const, text: question, products: [] },
      ].slice(-KEEP_MESSAGES)
    )
    ask.mutate({
      data: history.length
        ? { message: question, history }
        : { message: question },
    })
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {open && (
        <section
          id={panelId}
          aria-label={t("title")}
          className="flex h-[min(620px,calc(100dvh-7rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#d8ccbe] bg-[#fbf8f4] shadow-xl"
        >
          <header className="flex items-start gap-3 bg-[#247456] px-4 py-3 text-white">
            <Bot aria-hidden className="mt-0.5 size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">{t("title")}</h2>
              <p className="text-xs text-white/80">{t("subtitle")}</p>
            </div>
            {userId && messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([])
                  setError(null)
                }}
                aria-label={t("clear")}
                title={t("clear")}
                className="grid size-8 place-items-center rounded-full hover:bg-white/15"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("close")}
              className="grid size-8 place-items-center rounded-full hover:bg-white/15"
            >
              <X aria-hidden className="size-4" />
            </button>
          </header>

          <p className="flex gap-2 border-b border-[#e6ddd2] bg-[#f3efe9] px-4 py-2 text-[11px] leading-snug text-[#6b6863]">
            <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            {t("disclosure")}
          </p>

          <ol
            ref={list}
            aria-live="polite"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
          >
            <li className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-[#252821]">
              {t("welcome")}
            </li>
            {messages.map((message) => (
              <li
                key={message.id}
                className={
                  message.role === "user" ? "flex justify-end" : undefined
                }
              >
                <div
                  className={
                    message.role === "user"
                      ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-[#65be9c] px-3 py-2 text-sm whitespace-pre-wrap text-[#163a2d]"
                      : "max-w-[90%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm whitespace-pre-wrap text-[#252821]"
                  }
                >
                  <span className="sr-only">
                    {message.role === "user" ? t("you") : t("assistant")}:{" "}
                  </span>
                  {message.text}
                </div>
                {message.products.length > 0 && (
                  <ul aria-label={t("suggestions")} className="mt-2 grid gap-2">
                    {message.products.map((product) => (
                      <li key={product.productId}>
                        <Link
                          href={productPath(product)}
                          className="flex items-center gap-3 rounded-xl border border-[#e6ddd2] bg-white p-2 hover:border-[#247456]"
                        >
                          <span
                            aria-hidden
                            className="size-12 shrink-0 rounded-lg bg-[#ece5da] bg-cover bg-center"
                            style={
                              isDisplayableImage(product.image)
                                ? {
                                    backgroundImage: backgroundImage(
                                      product.image
                                    ),
                                  }
                                : undefined
                            }
                          />
                          <span className="min-w-0">
                            <span className="line-clamp-1 text-sm font-medium text-[#252821]">
                              {product.name}
                            </span>
                            <span className="text-sm font-semibold text-[#247456]">
                              {formatPriceRange(
                                product.price,
                                product.maxPrice
                              )}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
            {ask.isPending && (
              <li className="text-sm text-[#6b6863]">{t("thinking")}</li>
            )}
          </ol>

          {error && (
            <p role="alert" className="px-4 pb-2 text-sm text-[#b42318]">
              {t(`errors.${error}`)}
            </p>
          )}

          {userId ? (
            <form
              method="post"
              className="flex items-end gap-2 border-t border-[#e6ddd2] p-3"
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
                className="max-h-28 min-h-10 min-w-0 flex-1 resize-none rounded-2xl border border-[#d8ccbe] bg-white px-4 py-2 text-sm outline-none focus-visible:border-[#247456]"
              />
              <button
                type="submit"
                disabled={!question || ask.isPending}
                aria-label={t("send")}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#65be9c] text-[#163a2d] hover:bg-[#57b08e] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send aria-hidden className="size-4" />
              </button>
            </form>
          ) : (
            <p className="border-t border-[#e6ddd2] p-4 text-sm text-[#6b6863]">
              <Link
                href={`/login?next=${encodeURIComponent(pathname)}`}
                className="font-semibold text-[#247456] hover:underline"
              >
                {t("login")}
              </Link>{" "}
              {t("loginHint")}
            </p>
          )}
        </section>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t("close") : t("open")}
        className="grid size-14 place-items-center rounded-full bg-[#247456] text-white shadow-lg hover:bg-[#1d5e45]"
      >
        {open ? (
          <X aria-hidden className="size-6" />
        ) : (
          <Bot aria-hidden className="size-6" />
        )}
      </button>
    </div>
  )
}
