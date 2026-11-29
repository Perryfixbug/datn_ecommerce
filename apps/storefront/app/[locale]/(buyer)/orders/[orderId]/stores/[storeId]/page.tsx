import { notFound } from "next/navigation"
import { BuyerOrderDetails } from "@/components/anha-buyer-orders"

export default async function OrderPage({
  params,
}: {
  params: Promise<{ orderId: string; storeId: string }>
}) {
  const { orderId, storeId } = await params
  if (![orderId, storeId].every((id) => /^[1-9][0-9]{0,18}$/.test(id)))
    notFound()
  return <BuyerOrderDetails orderId={orderId} storeId={storeId} />
}
