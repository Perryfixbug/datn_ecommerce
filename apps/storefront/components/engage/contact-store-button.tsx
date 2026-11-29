"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getShopConversationsListConversationsQueryKey,
  useShopConversationsOpenConversation,
} from "@shared/api-client/shop"
import { MessageCircle } from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { useRouter } from "@/i18n/navigation"

import {
  contactInput,
  conversationHref,
  readEngageError,
} from "./engage-helpers"
import { useEngageErrorText } from "./engage-ui"

/**
 * Mở (hoặc dùng lại) hội thoại với gian hàng rồi chuyển tới trang tin nhắn.
 * Ưu tiên productId khi có để backend gắn ngữ cảnh sản phẩm. Chưa đăng nhập
 * thì interceptor 401 của client chuyển tới /login?next=.
 */
export function ContactStoreButton({
  storeId,
  productId,
  className,
}: {
  storeId?: string
  productId?: string
  className?: string
}) {
  const t = useTranslations("engage.messages")
  const errorText = useEngageErrorText()
  const router = useRouter()
  const client = useQueryClient()
  const open = useShopConversationsOpenConversation({
    mutation: {
      onSuccess: async (result) => {
        await client.invalidateQueries({
          queryKey: getShopConversationsListConversationsQueryKey(),
        })
        router.push(conversationHref(result.conversation.conversationId))
      },
      onError: (error) => {
        // 401 đã được interceptor chuyển hướng sang trang đăng nhập.
        if (readEngageError(error).kind === "unauthorized") return
        toast.error(errorText(error, t("openFailed")))
      },
    },
  })
  const data = contactInput({ storeId, productId })

  return (
    <button
      type="button"
      disabled={!data || open.isPending}
      aria-busy={open.isPending}
      className={
        className ??
        "inline-flex h-8 items-center gap-1.5 rounded-sm border border-[#247456] bg-[#e3efe8] px-3 text-xs font-semibold text-[#247456] transition hover:bg-[#d4e8dc] disabled:cursor-not-allowed disabled:opacity-50"
      }
      onClick={() => {
        if (data) open.mutate({ data })
      }}
    >
      <MessageCircle size={14} aria-hidden />
      {open.isPending ? t("opening") : t("chatNow")}
    </button>
  )
}
