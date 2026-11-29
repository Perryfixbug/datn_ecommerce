"use client"

import {
  useAnalyticsGetFinance,
  useAnalyticsGetOperations,
  useAnalyticsGetOverview,
  useAnalyticsGetRanking,
  useStoresListAdminStores,
} from "@shared/api-client/admin"
import { useState, type ReactNode } from "react"
import { Link } from "@/i18n/navigation"

const money = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
})
type Period = "all" | "last7Days"

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg bg-[#f1ede7] p-5">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="anha-admin-muted text-sm">{label}</dt>
      <dd className="mt-1 text-xl font-bold">{value ?? "—"}</dd>
    </div>
  )
}

export function AnhaDashboard({
  statistics = false,
}: {
  statistics?: boolean
}) {
  const [period, setPeriod] = useState<Period>("all")
  const filters = period === "last7Days" ? ({ period } as const) : undefined
  const overview = useAnalyticsGetOverview(filters)
  const finance = useAnalyticsGetFinance(filters)
  const operations = useAnalyticsGetOperations(filters)
  const ranking = useAnalyticsGetRanking(filters)
  const pending = useStoresListAdminStores({
    limit: 1,
    verificationStatus: "ChoDuyet",
  })
  const unavailable = [overview, finance, operations, ranking, pending].some(
    (result) => result.isError
  )

  return (
    <div className="space-y-5">
      <div>
        <h1>{statistics ? "Thống kê toàn sàn" : "Tổng quan sàn"}</h1>
        <p className="anha-admin-muted mt-2 text-sm">
          Tình hình hoạt động toàn sàn
        </p>
      </div>
      <div className="flex gap-2">
        {(
          [
            ["all", "Tất cả"],
            ["last7Days", "7 ngày"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className="anha-admin-button"
            aria-pressed={period === id}
            onClick={() => setPeriod(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {(overview.isPending ||
        finance.isPending ||
        operations.isPending ||
        ranking.isPending) && <p role="status">Đang cập nhật số liệu…</p>}
      {unavailable && (
        <p role="alert" className="anha-admin-panel p-3">
          Một số số liệu chưa tải được. Kiểm tra kết nối và quyền truy cập.
        </p>
      )}
      {!statistics && (
        <Panel title="Việc cần xử lý">
          <Link href="/stores" className="inline-grid gap-1 text-sm">
            <strong className="text-xl text-[#207454]">
              {pending.data?.total ?? "—"}
            </strong>
            Hồ sơ gian hàng chờ duyệt
          </Link>
        </Panel>
      )}
      <Panel title="Thống kê tài chính">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Metric
            label="Tổng thanh toán"
            value={
              finance.data
                ? money.format(BigInt(finance.data.totalPayments))
                : null
            }
          />
          <Metric
            label="Tổng hoàn tiền"
            value={
              finance.data
                ? money.format(BigInt(finance.data.totalRefunds))
                : null
            }
          />
          <Metric
            label="Đơn thành công"
            value={overview.data?.byStatus.ThanhCong}
          />
        </dl>
      </Panel>
      <Panel title="Thống kê vận hành">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Metric label="Tổng đơn" value={operations.data?.totalOrders} />
          <Metric label="Đơn hủy" value={operations.data?.cancelledOrders} />
          <Metric
            label="Tỷ lệ hủy"
            value={
              operations.data?.cancelRate == null
                ? null
                : new Intl.NumberFormat("vi-VN", {
                    style: "percent",
                    maximumFractionDigits: 1,
                  }).format(operations.data.cancelRate)
            }
          />
        </dl>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Top cửa hàng">
          <ol className="space-y-2">
            {ranking.data?.stores.slice(0, 5).map((store) => (
              <li
                key={store.storeId}
                className="flex justify-between gap-3 rounded bg-[#f9f6f2] p-3 text-sm"
              >
                <span>{store.name}</span>
                <strong>{money.format(BigInt(store.netRevenue))}</strong>
              </li>
            ))}
          </ol>
          {ranking.data?.stores.length === 0 && <p>Chưa có dữ liệu.</p>}
        </Panel>
        <Panel title="Top sản phẩm">
          <ol className="space-y-2">
            {ranking.data?.products.slice(0, 5).map((product) => (
              <li
                key={product.productId}
                className="flex justify-between gap-3 rounded bg-[#f9f6f2] p-3 text-sm"
              >
                <span>{product.name}</span>
                <strong>{product.unitsSold} đã bán</strong>
              </li>
            ))}
          </ol>
          {ranking.data?.products.length === 0 && <p>Chưa có dữ liệu.</p>}
        </Panel>
      </div>
    </div>
  )
}
