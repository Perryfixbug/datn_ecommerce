import { CONVERSATION_PARAM } from "@/components/engage/engage-helpers"
import { MessagesView } from "@/components/engage/messages-view"

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const shop = (await searchParams)[CONVERSATION_PARAM]
  return (
    <MessagesView
      initialStoreCode={typeof shop === "string" && shop ? shop : undefined}
    />
  )
}
