import { MessagesView } from "@/components/engage/messages-view"

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string | string[] }>
}) {
  const { c } = await searchParams
  return (
    <MessagesView
      initialConversationId={typeof c === "string" && c ? c : undefined}
    />
  )
}
