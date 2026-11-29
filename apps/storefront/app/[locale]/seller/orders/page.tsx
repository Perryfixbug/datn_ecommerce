import { SellerTable } from "@/components/anha-seller-table"
import { Link } from "@/i18n/navigation"
import { money } from "@/lib/shop-preview-contract"
import { getSellerResource, orderList } from "@/lib/seller-resources"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ store?: string; cursor?: string }>
}) {
  const { store, cursor } = await searchParams
  const path =
    typeof store === "string" && /^[1-9][0-9]{0,18}$/.test(store)
      ? `stores/${store}/orders`
      : null
  const params = new URLSearchParams({ limit: "8" })
  if (typeof cursor === "string") params.set("cursor", cursor)
  const result = path
    ? await getSellerResource(`${path}?${params}`, orderList)
    : null
  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        Đơn hàng
      </h1>
      {!path && (
        <p>
          Chọn một gian hàng trong{" "}
          <Link href="/seller" className="font-semibold underline">
            Cửa hàng của tôi
          </Link>
          .
        </p>
      )}
      {result?.error && <p role="status">{result.error}</p>}
      {result?.data && (
        <>
          <SellerTable
            headings={["Mã đơn", "Người mua", "Tổng tiền", "Trạng thái"]}
            rows={result.data.items.map((item) => ({
              id: item.orderId,
              cells: [
                item.code,
                item.buyerName,
                money.format(BigInt(item.total)),
                item.status,
              ],
            }))}
          />
          {result.data.nextCursor && (
            <Link
              className="text-sm font-semibold text-[#21664e]"
              href={{
                pathname: "/seller/orders",
                query: { store, cursor: result.data.nextCursor },
              }}
            >
              Trang sau
            </Link>
          )}
        </>
      )}
    </section>
  )
}
