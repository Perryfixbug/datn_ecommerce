import { ComplaintForm } from "@/components/engage/complaint-form"

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined
}

export default async function NewComplaintPage({
  searchParams,
}: {
  searchParams: Promise<{
    orderId?: string | string[]
    storeId?: string | string[]
  }>
}) {
  const params = await searchParams
  return (
    <ComplaintForm
      orderId={single(params.orderId)}
      storeId={single(params.storeId)}
    />
  )
}
