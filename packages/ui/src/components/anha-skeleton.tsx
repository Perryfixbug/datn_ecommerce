import type { ReactNode } from "react"

import { cn } from "@shared/ui/lib/utils"

// Khối dựng khung chờ (skeleton) dùng chung cho storefront, seller và admin.
// Mỗi route tự ghép các khối này trong `loading.tsx` theo đúng bố cục trang
// thật, để nội dung thay vào không làm trang nhảy. Màu theo bảng màu Anhà.
// Không dùng hook nên chạy được trong Server Component.

/** Một khối xám nhấp nháy; kích thước và bo góc truyền qua `className`. */
export function Bone({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-[#ece5da]", className)}
    />
  )
}

/** Vài dòng chữ giả, dòng cuối ngắn hơn. */
export function BoneLines({
  lines = 3,
  className,
}: {
  lines?: number
  className?: string
}) {
  return (
    <div aria-hidden="true" className={cn("grid gap-2", className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Bone
          key={index}
          className={cn("h-3.5", index === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  )
}

/**
 * Vỏ ngoài của khung chờ: đánh dấu vùng đang tải cho trình đọc màn hình
 * (`aria-busy` + nhãn ẩn). `label` là chuỗi "Đang tải…" đã dịch của app.
 */
export function SkeletonRegion({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}
