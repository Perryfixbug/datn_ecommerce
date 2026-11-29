import { SellerTable } from "@/components/anha-seller-table"
import { money } from "@/lib/shop-preview-contract"
import {
  getSellerResource,
  walletHistory,
  walletSummary,
} from "@/lib/seller-resources"

export default async function SellerWalletPage() {
  const [summary, history] = await Promise.all([
    getSellerResource("wallet", walletSummary),
    getSellerResource("wallet/transactions", walletHistory),
  ])
  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          Ví Anhà
        </h1>
        <p className="mt-2 text-sm text-[#655f57]">
          Tiền bán hàng, tiền tạm giữ và lịch sử giao dịch
        </p>
      </div>
      {summary.error && <p role="status">{summary.error}</p>}
      {summary.data && (
        <dl className="grid gap-4 rounded-lg bg-[#f1ede7] p-5 sm:grid-cols-2">
          <div>
            <dt className="text-sm">Số dư khả dụng</dt>
            <dd className="text-2xl font-bold text-[#21664e]">
              {money.format(BigInt(summary.data.available))}
            </dd>
          </div>
          <div>
            <dt className="text-sm">Tiền tạm giữ</dt>
            <dd className="text-2xl font-bold text-[#21664e]">
              {money.format(BigInt(summary.data.held))}
            </dd>
          </div>
        </dl>
      )}
      <h2 className="font-semibold">Lịch sử giao dịch</h2>
      {history.error && <p role="status">{history.error}</p>}
      {history.data && (
        <SellerTable
          headings={["Mã giao dịch", "Loại", "Số tiền", "Trạng thái"]}
          rows={history.data.items.map((item) => ({
            id: item.transactionId,
            cells: [
              item.transactionId,
              item.type,
              money.format(BigInt(item.amount)),
              item.status,
            ],
          }))}
        />
      )}
    </section>
  )
}
