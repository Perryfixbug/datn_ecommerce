import type { ReactNode } from "react"

import {
  Bone,
  BoneLines,
  SkeletonRegion,
} from "@shared/ui/components/anha-skeleton"
import { cn } from "@shared/ui/lib/utils"

// Các khối khung chờ của kênh người bán, bám theo kích thước thật của
// SellerPageHeader, SellerCard, bảng, bộ lọc và ô số liệu. Mỗi `loading.tsx`
// tự ghép các khối này theo đúng bố cục trang của mình. Không dùng hook nên
// chạy được trong Server Component.

/** Vỏ ngoài của khung chờ trong vùng `main` của layout kênh người bán. */
export function SellerSkeletonPage({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <SkeletonRegion label={label} className="space-y-6">
      {children}
    </SkeletonRegion>
  )
}

type HeaderAction = "primary" | "outline" | "small" | "badge" | "segmented"

const actionClass: Record<HeaderAction, string> = {
  primary: "h-11 w-36 rounded-full",
  outline: "h-11 w-32 rounded-full",
  small: "h-9 w-28 rounded-full",
  badge: "h-6 w-24 rounded",
  segmented: "h-11 w-56 rounded-full",
}

/** Đầu trang: tiêu đề, mô tả tùy chọn và nhóm nút hành động bên phải. */
export function PageHeaderSkeleton({
  titleWidth = "w-64",
  description = false,
  titleBadge = false,
  actions = [],
}: {
  titleWidth?: string
  description?: boolean
  titleBadge?: boolean
  actions?: readonly HeaderAction[]
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <Bone className={cn("h-9 max-w-full md:h-10", titleWidth)} />
          {titleBadge && <Bone className="h-6 w-20 rounded" />}
        </div>
        {description && <Bone className="mt-2.5 h-4 w-80 max-w-full" />}
      </div>
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {actions.map((action, index) => (
            <Bone key={index} className={actionClass[action]} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Liên kết "‹ Quay lại" phía trên tiêu đề trang chi tiết/form. */
export function BackLinkSkeleton() {
  return <Bone className="h-5 w-36" />
}

/** Thẻ nền #f3efe9 giống SellerCard/Card, có tiêu đề và hành động tùy chọn. */
export function CardSkeleton({
  title = true,
  titleWidth = "w-40",
  description = false,
  action,
  className,
  children,
}: {
  title?: boolean
  titleWidth?: string
  description?: boolean
  action?: ReactNode
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cn("rounded-lg bg-[#f3efe9] p-5 md:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            {title && <Bone className={cn("h-6", titleWidth)} />}
            {description && <Bone className="h-4 w-56 max-w-full" />}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  )
}

/** Dãy nút lọc dạng viên thuốc (tab trạng thái, FilterPills). */
export function PillsSkeleton({
  count,
  className,
  pillClassName = "h-8 w-24",
}: {
  count: number
  className?: string
  pillClassName?: string
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {Array.from({ length: count }, (_, index) => (
        <Bone
          key={index}
          className={cn("rounded-full", pillClassName, index === 0 && "w-20")}
        />
      ))}
    </div>
  )
}

/** Nhóm nút gộp trong khung viền (bộ chọn kỳ, lọc trạng thái cửa hàng). */
export function SegmentedSkeleton({
  count,
  className,
}: {
  count: number
  className?: string
}) {
  return (
    <div
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-lg border border-[#d8ccbe] bg-[#fbf8f3] p-1",
        className
      )}
    >
      {Array.from({ length: count }, (_, index) => (
        <Bone key={index} className="h-8 w-20" />
      ))}
    </div>
  )
}

/** Ô nhập/tìm kiếm cao h-11 (hoặc theo `className`). */
export function InputSkeleton({ className }: { className?: string }) {
  return <Bone className={cn("h-11 w-full rounded-lg", className)} />
}

/** Một trường form: nhãn và ô nhập (hoặc vùng văn bản). */
export function FieldSkeleton({
  textarea = false,
  labelWidth = "w-28",
  className,
}: {
  textarea?: boolean
  labelWidth?: string
  className?: string
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Bone className={cn("h-4", labelWidth)} />
      <Bone className={cn("w-full rounded-lg", textarea ? "h-24" : "h-11")} />
    </div>
  )
}

/** Hàng nút cuối form, canh phải (Hủy + Lưu). */
export function FormActionsSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="flex flex-wrap justify-end gap-3">
      {Array.from({ length: count }, (_, index) => (
        <Bone
          key={index}
          className={cn(
            "h-11 rounded-full",
            index === count - 1 ? "w-36" : "w-24"
          )}
        />
      ))}
    </div>
  )
}

/** Lưới ô số liệu (KpiTile/SellerMetric) nền #fbf8f3. */
export function KpiTilesSkeleton({
  count,
  className = "sm:grid-cols-2 lg:grid-cols-4",
  footer = false,
}: {
  count: number
  className?: string
  footer?: boolean
}) {
  return (
    <div className={cn("grid gap-3", className)}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="min-w-0 rounded-lg bg-[#fbf8f3] p-4">
          <Bone className="h-4 w-24" />
          <Bone className="mt-2 h-7 w-32 max-w-full" />
          {footer && <Bone className="mt-2 h-3 w-16" />}
        </div>
      ))}
    </div>
  )
}

/** Danh sách cặp nhãn – giá trị hai đầu dòng (InfoList, dl tổng tiền). */
export function InfoRowsSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex justify-between gap-3">
          <Bone className="h-4 w-24" />
          <Bone className={cn("h-4", index % 2 ? "w-20" : "w-32")} />
        </div>
      ))}
    </div>
  )
}

/** Dòng thời gian dạng đường kẻ trái (lịch sử đơn, trả hàng, tranh chấp). */
export function TimelineSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 border-l-2 border-[#e4dbcf] pl-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-1.5">
          <Bone className="h-4 w-40" />
          <Bone className="h-3 w-28" />
        </div>
      ))}
    </div>
  )
}

export type SkeletonColumn =
  | "product"
  | "text"
  | "lines"
  | "money"
  | "badge"
  | "thumb"
  | "actions"

function SkeletonCell({ kind }: { kind: SkeletonColumn }) {
  switch (kind) {
    case "product":
      return (
        <div className="flex items-center gap-3">
          <Bone className="size-12 shrink-0" />
          <div className="grid flex-1 gap-1.5">
            <Bone className="h-4 w-40" />
            <Bone className="h-3 w-24" />
          </div>
        </div>
      )
    case "lines":
      return (
        <div className="grid gap-1.5">
          <Bone className="h-4 w-32" />
          <Bone className="h-3 w-20" />
        </div>
      )
    case "money":
      return <Bone className="h-4 w-20" />
    case "badge":
      return <Bone className="h-5 w-20 rounded" />
    case "thumb":
      return <Bone className="size-10" />
    case "actions":
      return (
        <div className="flex justify-end gap-1.5">
          <Bone className="size-8 rounded-full" />
          <Bone className="size-8 rounded-full" />
        </div>
      )
    default:
      return <Bone className="h-4 w-24" />
  }
}

/**
 * Bảng dữ liệu: hàng tiêu đề và vài hàng giả theo đúng số cột, kiểu ô của
 * bảng thật. `surface` là nền khung bảng (#f3efe9 đứng riêng, #fbf8f3 trong thẻ).
 */
export function TableSkeleton({
  columns,
  rows = 5,
  minWidth = "min-w-[820px]",
  surface = "page",
}: {
  columns: readonly SkeletonColumn[]
  rows?: number
  minWidth?: string
  surface?: "page" | "card"
}) {
  return (
    <div
      className={cn(
        "overflow-x-auto rounded-lg",
        surface === "page" ? "bg-[#f3efe9]" : "bg-[#fbf8f3]"
      )}
    >
      <table aria-hidden="true" className={cn("w-full", minWidth)}>
        <thead>
          <tr className="border-b border-[#e4dbcf]">
            {columns.map((kind, index) => (
              <th key={index} className="px-4 py-3">
                <Bone
                  className={cn("h-3 w-16", kind === "actions" && "ml-auto")}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, row) => (
            <tr key={row} className="border-t border-[#e4dbcf] first:border-0">
              {columns.map((kind, index) => (
                <td key={index} className="px-4 py-3 align-middle">
                  <SkeletonCell kind={kind} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Hai nút phân trang cursor canh phải. */
export function PagerSkeleton({ summary = false }: { summary?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2",
        summary ? "justify-between" : "justify-end"
      )}
    >
      {summary && <Bone className="h-4 w-28" />}
      <div className="flex gap-2">
        <Bone className="h-9 w-24 rounded-full" />
        <Bone className="h-9 w-24 rounded-full" />
      </div>
    </div>
  )
}

/** Thẻ trong danh sách dạng thẻ (tranh chấp, thông báo): badge, tiêu đề, mô tả. */
export function ListCardSkeleton({
  badges = 1,
  lines = 2,
  action = true,
}: {
  badges?: number
  lines?: number
  action?: boolean
}) {
  return (
    <div className="rounded-lg bg-[#f3efe9] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {Array.from({ length: badges }, (_, index) => (
              <Bone key={index} className="h-5 w-20 rounded" />
            ))}
          </div>
          <Bone className="h-5 w-64 max-w-full" />
          <BoneLines lines={lines} className="max-w-xl" />
        </div>
        {action && <Bone className="h-9 w-24 rounded-full" />}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Khối ghép dùng ở nhiều trang (tổng quan/báo cáo, form sản phẩm, form video).

/** Liên kết nhỏ góc phải thẻ ("Xem ví", "Xem đơn hàng"). */
function CardLinkSkeleton() {
  return <Bone className="h-4 w-24" />
}

/** Bộ chọn kỳ thống kê: Hôm nay, 7 ngày, 30 ngày, Tùy chọn. */
export function PeriodPickerSkeleton() {
  return <SegmentedSkeleton count={4} />
}

/** Báo cáo tài chính: 3 ô số liệu (4 ô ở trang báo cáo chi tiết). */
export function FinanceCardSkeleton({
  detailed = false,
}: {
  detailed?: boolean
}) {
  return (
    <CardSkeleton description action={<CardLinkSkeleton />}>
      <KpiTilesSkeleton
        count={detailed ? 4 : 3}
        footer
        className={cn(
          "sm:grid-cols-2",
          detailed ? "lg:grid-cols-4" : "lg:grid-cols-3"
        )}
      />
    </CardSkeleton>
  )
}

/** Hiệu quả vận hành: 4 ô số liệu. */
export function OperationsCardSkeleton() {
  return (
    <CardSkeleton description action={<CardLinkSkeleton />}>
      <KpiTilesSkeleton count={4} footer />
    </CardSkeleton>
  )
}

const chartBars = [
  "h-1/3",
  "h-1/2",
  "h-2/5",
  "h-3/4",
  "h-3/5",
  "h-4/5",
  "h-1/2",
]

/** Tăng trưởng: nút chuyển Doanh thu/Đơn và biểu đồ cột cao h-48. */
export function GrowthCardSkeleton({ totals = false }: { totals?: boolean }) {
  return (
    <CardSkeleton
      titleWidth="w-32"
      description
      action={<Bone className="h-8 w-36" />}
    >
      <div className="space-y-4">
        {totals && (
          <KpiTilesSkeleton count={2} footer className="sm:grid-cols-2" />
        )}
        <div className="flex gap-2">
          <div className="flex h-48 w-10 flex-col justify-between">
            <Bone className="h-2.5 w-8" />
            <Bone className="h-2.5 w-8" />
            <Bone className="h-2.5 w-8" />
          </div>
          <div className="flex h-48 flex-1 items-end gap-2 border-b border-[#d8ccbe]">
            {chartBars.map((height, index) => (
              <Bone
                key={index}
                className={cn("flex-1 rounded-b-none", height)}
              />
            ))}
          </div>
        </div>
      </div>
    </CardSkeleton>
  )
}

/** Top 5 sản phẩm: hạng, ảnh vuông 44px, tên và số bán. */
export function TopProductsCardSkeleton() {
  return (
    <CardSkeleton description>
      <div className="space-y-2">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-lg bg-[#fbf8f3] p-2.5"
          >
            <Bone className="h-4 w-4" />
            <Bone className="size-11 shrink-0" />
            <div className="grid flex-1 gap-1.5">
              <Bone className="h-4 w-3/4" />
              <Bone className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </CardSkeleton>
  )
}

/**
 * Form sản phẩm (tạo mới/chỉnh sửa): cột form gồm thông tin cơ bản, ảnh,
 * thông số, biến thể; cột phải gồm thẻ hoàn thiện và xem trước.
 */
export function ProductFormSkeleton({ mode }: { mode: "create" | "edit" }) {
  return (
    <>
      <BackLinkSkeleton />
      <PageHeaderSkeleton titleWidth="w-72" actions={["primary"]} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <CardSkeleton>
            <div className="space-y-4">
              <FieldSkeleton />
              <div className="grid gap-4 md:grid-cols-2">
                <FieldSkeleton />
                <FieldSkeleton />
              </div>
              <div className="grid gap-1.5">
                <Bone className="h-4 w-36" />
                <PillsSkeleton count={4} />
              </div>
              <FieldSkeleton textarea />
              <FieldSkeleton />
            </div>
          </CardSkeleton>
          <CardSkeleton description>
            <div className="space-y-3">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="flex items-start gap-3">
                  <Bone className="size-14 shrink-0" />
                  <InputSkeleton />
                </div>
              ))}
            </div>
          </CardSkeleton>
          <CardSkeleton description>
            <div className="space-y-2">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className="grid items-start gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]"
                >
                  <InputSkeleton />
                  <InputSkeleton />
                  <Bone className="size-11 rounded-full" />
                </div>
              ))}
            </div>
          </CardSkeleton>
          <CardSkeleton description={mode === "edit"}>
            {mode === "create" && <InputSkeleton className="mb-4" />}
            <TableSkeleton
              columns={["text", "text", "thumb", "money", "text", "actions"]}
              rows={2}
              minWidth={mode === "create" ? "min-w-[680px]" : "min-w-[720px]"}
              surface="card"
            />
          </CardSkeleton>
        </div>
        <aside className="space-y-6">
          <CardSkeleton title={false}>
            <Bone className="h-5 w-32" />
            <Bone className="mt-2 mb-3 h-3 w-40" />
            <Bone className="mb-4 h-1.5 w-full rounded-full" />
            <div className="space-y-2">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Bone className="size-4 rounded-full" />
                  <Bone className="h-4 w-36" />
                </div>
              ))}
            </div>
          </CardSkeleton>
          <div className="space-y-3">
            <Bone className="h-5 w-24" />
            <div className="overflow-hidden rounded-lg bg-[#f3efe9]">
              <Bone className="aspect-square w-full rounded-none" />
              <div className="space-y-2 p-4">
                <Bone className="h-4 w-3/4" />
                <Bone className="h-4 w-1/3" />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}

/** Form video ngắn: nội dung + xem trước dọc 9:12, chọn sản phẩm, nút lưu. */
export function VideoFormSkeleton({ edit = false }: { edit?: boolean }) {
  return (
    <>
      <BackLinkSkeleton />
      <PageHeaderSkeleton
        titleWidth="w-56"
        description
        actions={edit ? ["outline"] : []}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <CardSkeleton titleWidth="w-28">
          <div className="space-y-4">
            <FieldSkeleton />
            <FieldSkeleton textarea />
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
        </CardSkeleton>
        <CardSkeleton titleWidth="w-24">
          <Bone className="aspect-[9/12] w-full rounded-lg" />
        </CardSkeleton>
      </div>
      <CardSkeleton description>
        <InputSkeleton className="mb-4" />
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-lg bg-[#fbf8f3] p-2.5"
            >
              <Bone className="size-4 shrink-0" />
              <Bone className="size-10 shrink-0" />
              <Bone className="h-4 flex-1" />
            </div>
          ))}
        </div>
      </CardSkeleton>
      <FormActionsSkeleton />
    </>
  )
}

const authCollage = [
  "row-span-2",
  "col-span-2 row-span-2",
  "row-span-3",
  "row-span-2",
  "col-span-2 row-span-2",
  "row-span-1",
]

/**
 * Khung trang xác thực (AuthFrame): ảnh ghép bên trái, form bên phải với số
 * trường đúng theo từng trang. Đầu trang thương hiệu nằm ở layout nên giữ nguyên.
 */
export function AuthFrameSkeleton({
  label,
  fields,
  subtitle = false,
  forgotLink = false,
  footer = true,
}: {
  label: string
  fields: number
  subtitle?: boolean
  forgotLink?: boolean
  footer?: boolean
}) {
  return (
    <SkeletonRegion
      label={label}
      className="mx-auto w-[min(100%-2rem,1248px)] py-8 md:py-10"
    >
      <Bone className="h-5 w-44" />
      <div className="mt-6 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_416px] lg:gap-16">
        <div className="hidden lg:block">
          <div className="mb-6 grid justify-items-center gap-2">
            <Bone className="h-3 w-48" />
            <Bone className="h-7 w-40" />
          </div>
          <div className="grid grid-flow-row-dense auto-rows-[64px] grid-cols-4 gap-2">
            {authCollage.map((span, index) => (
              <Bone key={index} className={cn("rounded-none", span)} />
            ))}
          </div>
        </div>
        <div className="w-full">
          <div className="mb-5">
            <Bone className="mx-auto h-10 w-56" />
            {subtitle && <BoneLines lines={2} className="mt-3" />}
          </div>
          <div className="grid gap-4">
            {Array.from({ length: fields }, (_, index) => (
              <FieldSkeleton key={index} labelWidth="w-24" />
            ))}
            {forgotLink && <Bone className="-mt-1 h-3 w-28 justify-self-end" />}
            <Bone className="mt-1 h-11 w-full rounded-full" />
          </div>
          {footer && <Bone className="mx-auto mt-5 h-4 w-52" />}
        </div>
      </div>
    </SkeletonRegion>
  )
}
