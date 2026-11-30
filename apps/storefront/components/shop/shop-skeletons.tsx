import {
  Bone,
  BoneLines,
  SkeletonRegion,
} from "@shared/ui/components/anha-skeleton"
import { cn } from "@shared/ui/lib/utils"
import type { ReactNode } from "react"

// Khung chờ có thể hiển thị trước khi AnhaStorefront (nơi nạp CSS) có mặt.
import "../anha-storefront.css"

// Mảnh khung chờ dùng chung cho các `loading.tsx` của storefront. Mỗi mảnh
// giữ đúng vỏ ngoài (độ rộng, nền, bo góc, khoảng cách) của thành phần thật
// tương ứng để nội dung thay vào không làm trang nhảy. Không dùng hook nên
// chạy được trong Server Component.

/**
 * Vỏ khung chờ. `header`: route tự dựng AnhaStorefront trong page (giỏ hàng,
 * sản phẩm…) nên khung chờ phải vẽ cả đầu trang; bỏ đi khi loading nằm trong
 * layout đã có đầu trang (nhóm (buyer), (auth)).
 */
export function ShopSkeleton({
  label,
  header = false,
  children,
}: {
  label: string
  header?: boolean
  children: ReactNode
}) {
  return (
    <SkeletonRegion
      label={label}
      className={header ? "min-h-svh bg-[#f9f6f2]" : undefined}
    >
      {header && <ShopHeaderSkeleton />}
      {children}
    </SkeletonRegion>
  )
}

/** Đầu trang người mua (ShopHeader): logo, menu, ô tìm kiếm, biểu tượng. */
export function ShopHeaderSkeleton() {
  return (
    <div className="bg-[#fcf3e8]">
      <div className="anha-shop-width flex items-center gap-8 py-4 lg:min-h-28">
        <Bone className="h-7 w-20" />
        <div className="hidden items-center gap-8 md:flex">
          <Bone className="h-4 w-32" />
          <Bone className="h-4 w-28" />
          <Bone className="h-4 w-24" />
        </div>
        <Bone className="ml-auto h-11 w-full max-w-md rounded-full" />
        <div className="hidden gap-3 sm:flex">
          <Bone className="size-9 rounded-full" />
          <Bone className="size-9 rounded-full" />
        </div>
      </div>
    </div>
  )
}

/** Thẻ sản phẩm (ShopProductCard): ảnh vuông và ba dòng chữ. */
export function ProductCardSkeleton() {
  return (
    <li className="flex flex-col overflow-hidden rounded-lg bg-[#f3efe9]">
      <Bone className="aspect-square rounded-none" />
      <div className="grid gap-2 p-3">
        <Bone className="h-4 w-3/4" />
        <Bone className="h-3 w-1/2" />
        <Bone className="h-4 w-1/3" />
      </div>
    </li>
  )
}

/** Lưới sản phẩm 2/3/4 cột như ShopProductFeed và ProductListSection. */
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </ul>
  )
}

/** Mục lưới sản phẩm có tiêu đề (ProductListSection/ProductSection). */
export function ProductSectionSkeleton({
  count = 4,
  divider = true,
}: {
  count?: number
  divider?: boolean
}) {
  return (
    <section
      className={cn(
        "anha-shop-width mt-12",
        divider && "border-t border-[#ddd5cb] pt-8"
      )}
    >
      <Bone className="h-9 w-56" />
      <div className="mt-5">
        <ProductGridSkeleton count={count} />
      </div>
    </section>
  )
}

/** Liên kết quay lại cỡ chữ nhỏ (BackLink, "‹ Về trang chủ"). */
export function BackLinkSkeleton({ className }: { className?: string }) {
  return <Bone className={cn("h-4 w-28", className)} />
}

/** Tiêu đề trang người mua `text-3xl md:text-4xl`. */
export function PageTitleSkeleton({ className }: { className?: string }) {
  return <Bone className={cn("h-9 w-56 md:h-10 md:w-72", className)} />
}

/** Tiêu đề khu tài khoản `text-[32px]` nằm dưới ảnh bìa. */
export function AccountTitleSkeleton({ className }: { className?: string }) {
  return <Bone className={cn("h-10 w-56", className)} />
}

/** Một trường form tài khoản (FormField + ô nhập cao 44px). */
export function FormFieldSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Bone className="h-4 w-28" />
      <Bone className="h-11 w-full" />
    </div>
  )
}

/** Thanh bước thanh toán (CheckoutSteps): giỏ › mã giảm giá › địa chỉ › … */
export function CheckoutStepsSkeleton() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {["w-16", "w-24", "w-20", "w-24"].map((width, index) => (
        <Bone key={index} className={cn("h-4", width)} />
      ))}
    </div>
  )
}

/** Thẻ tóm tắt bên phải (SummaryCard): tiêu đề, các dòng tiền, nút. */
export function SummaryCardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <aside className="space-y-4 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] p-5 lg:sticky lg:top-6">
      <Bone className="h-6 w-40" />
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className={cn(
              "flex items-center justify-between gap-3",
              index === rows - 1 && "border-t border-[#ddd5cb] pt-3"
            )}
          >
            <Bone className="h-4 w-28" />
            <Bone className="h-4 w-20" />
          </div>
        ))}
      </div>
      <Bone className="h-11 w-full rounded-full" />
    </aside>
  )
}

/** Dòng sản phẩm trong đơn/giỏ: ảnh nhỏ, tên, phân loại, thành tiền. */
export function OrderLineSkeleton() {
  return (
    <li className="flex items-center gap-3 py-3">
      <Bone className="size-12 shrink-0 rounded-sm" />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <Bone className="h-4 w-1/2" />
        <Bone className="h-3 w-1/3" />
      </div>
      <Bone className="h-4 w-20 shrink-0" />
    </li>
  )
}

/** Thẻ đơn hàng (OrderCard trong anha-buyer-orders). */
export function OrderCardSkeleton({
  lines = 2,
  details = false,
}: {
  lines?: number
  details?: boolean
}) {
  return (
    <article className="rounded-md bg-[#f3efe9] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bone className="size-7 rounded-full" />
          <Bone className="h-4 w-32" />
        </div>
        {!details && <Bone className="h-7 w-24 rounded-sm" />}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Bone className="h-3.5 w-28" />
        <Bone className="h-3.5 w-24" />
        <Bone className="h-3.5 w-32" />
      </div>
      <ul className="mt-3 divide-y divide-[#ddd5cb] border-t border-[#ddd5cb]">
        {Array.from({ length: lines }, (_, index) => (
          <OrderLineSkeleton key={index} />
        ))}
      </ul>
      {!details && (
        <>
          <div className="flex items-center justify-end gap-3 border-t border-[#ddd5cb] pt-3">
            <Bone className="h-3.5 w-16" />
            <Bone className="h-6 w-28" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Bone className="h-3.5 w-48" />
            <Bone className="h-3.5 w-20" />
          </div>
        </>
      )}
    </article>
  )
}

/** Hàng danh sách có biểu tượng tròn (thông báo, hội thoại). */
export function IconRowSkeleton({
  icon = "size-9",
  meta = true,
  className,
}: {
  icon?: string
  meta?: boolean
  className?: string
}) {
  return (
    <li className={cn("flex items-start gap-3", className)}>
      <Bone className={cn("shrink-0 rounded-full", icon)} />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <Bone className="h-4 w-1/2" />
        <Bone className="h-3 w-5/6" />
      </div>
      {meta && <Bone className="hidden h-3 w-16 shrink-0 sm:block" />}
    </li>
  )
}

/** Thẻ nền kem có tiêu đề nhỏ (Card trong khiếu nại, địa chỉ giao hàng…). */
export function TitledCardSkeleton({
  lines = 2,
  className,
  children,
}: {
  lines?: number
  className?: string
  children?: ReactNode
}) {
  return (
    <section
      className={cn(
        "space-y-2 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-4",
        className
      )}
    >
      <Bone className="h-4 w-32" />
      {children ?? <BoneLines lines={lines} />}
    </section>
  )
}

/** Mục đánh giá (ReviewsBoard): tiêu đề, khối điểm, bộ lọc, danh sách. */
export function ReviewsSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="space-y-5">
      <Bone className="h-7 w-48 md:h-8" />
      <div className="grid gap-5 rounded-md bg-[#f3efe9] p-5 md:grid-cols-[1fr_minmax(0,320px)] md:items-center">
        <div className="flex items-baseline gap-3">
          <Bone className="h-9 w-14" />
          <Bone className="h-4 w-24" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Bone key={index} className="h-2 w-full rounded-full" />
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <Bone className="h-9 w-28" />
        <Bone className="h-9 w-32" />
      </div>
      <ul className="divide-y divide-[#ddd5cb]">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="grid grid-cols-[auto_1fr] gap-3 py-5">
            <Bone className="size-8 rounded-full" />
            <div className="space-y-1.5">
              <Bone className="h-4 w-32" />
              <Bone className="h-3 w-24" />
              <BoneLines lines={2} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Cột bộ lọc 260px nền kem (ShopSearchFilters, danh mục gian hàng). */
export function FilterPanelSkeleton({
  fields = 3,
  options = 3,
}: {
  fields?: number
  options?: number
}) {
  return (
    <div className="grid content-start gap-4 rounded-md bg-[#f3efe9] p-5">
      <Bone className="h-5 w-24" />
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="grid gap-1.5">
          <Bone className="h-4 w-24" />
          <Bone className="h-10 w-full rounded-sm" />
        </div>
      ))}
      <div className="grid gap-2">
        <Bone className="h-4 w-20" />
        {Array.from({ length: options }, (_, index) => (
          <Bone key={index} className="h-4 w-28" />
        ))}
      </div>
      <Bone className="h-10 w-full rounded-sm" />
      <Bone className="mx-auto h-4 w-24" />
    </div>
  )
}

/**
 * Cột form xác thực 448px căn giữa (AuthFrame): tiêu đề, phụ đề tuỳ chọn,
 * các trường, nút chính và dòng liên kết phía dưới.
 */
export function AuthFrameSkeleton({
  fields,
  subtitle = false,
  footer = 1,
}: {
  fields: number
  subtitle?: boolean
  footer?: number
}) {
  return (
    <div className="mx-auto w-full max-w-[448px] px-4 py-[clamp(3rem,8vw,7.5rem)]">
      <div className="mb-5 grid justify-items-center gap-2">
        <Bone className="h-10 w-48" />
        {subtitle && <Bone className="h-4 w-72 max-w-full" />}
      </div>
      <div className="grid gap-4">
        {Array.from({ length: fields }, (_, index) => (
          <FormFieldSkeleton key={index} />
        ))}
        <Bone className="mt-1 h-11 w-full rounded-full" />
      </div>
      <div className="mt-5 grid justify-items-center gap-4">
        {Array.from({ length: footer }, (_, index) => (
          <Bone key={index} className={index ? "h-4 w-56" : "h-4 w-32"} />
        ))}
      </div>
    </div>
  )
}
