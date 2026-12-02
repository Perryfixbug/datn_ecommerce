import { getTranslations } from "next-intl/server"

import { SellerMessages } from "@/components/seller-engage/seller-messages"
import { SellerSelectStore } from "@/components/seller/seller-query-state"
import { SellerPageHeader } from "@/components/seller/seller-ui"
import { getSelectedStoreId } from "@/lib/selected-store-server"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

// ConversationId dạng buyerId:storeId (bigint dương).
const CONVERSATION_ID = /^[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$/

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const storeId = await getSelectedStoreId()
  if (!storeId) {
    const t = await getTranslations("sellerEngage.messages")
    return (
      <section className="space-y-6">
        <SellerPageHeader title={t("title")} />
        <SellerSelectStore />
      </section>
    )
  }
  const conversationId =
    typeof params.c === "string" && CONVERSATION_ID.test(params.c)
      ? params.c
      : undefined
  return (
    <SellerMessages
      key={storeId}
      storeId={storeId}
      initialConversationId={conversationId}
    />
  )
}
