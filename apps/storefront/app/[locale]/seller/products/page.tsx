import { SellerTable } from "@/components/anha-seller-table"
import { Link } from "@/i18n/navigation"
import { money } from "@/lib/shop-preview-contract"
import { getSellerResource, productList } from "@/lib/seller-resources"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ store?: string; cursor?: string }>
}) {
  const { store, cursor } = await searchParams
  const path =
    typeof store === "string" && /^[1-9][0-9]{0,18}$/.test(store)
      ? `stores/${store}/products`
      : null
  const params = new URLSearchParams({ limit: "8" })
  if (typeof cursor === "string") params.set("cursor", cursor)
  const result = path
    ? await getSellerResource(`${path}?${params}`, productList)
    : null
  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        Sản phẩm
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
            headings={[
              "Sản phẩm",
              "Phân loại",
              "Giá bán",
              "Tồn kho",
              "Trạng thái",
            ]}
            rows={result.data.items.map((item) => ({
              id: item.productId,
              cells: [
                item.name,
                item.variantCount,
                money.format(BigInt(item.price)),
                item.stock,
                item.status,
              ],
            }))}
          />
          {result.data.nextCursor && (
            <Link
              className="text-sm font-semibold text-[#21664e]"
              href={{
                pathname: "/seller/products",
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
