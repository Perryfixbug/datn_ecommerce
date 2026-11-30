import type { ReactNode } from "react"

import { Bone, BoneLines } from "@shared/ui/components/anha-skeleton"
import { cn } from "@shared/ui/lib/utils"

// Mảnh khung chờ dùng lại cho các `loading.tsx` của trang quản trị. Mỗi route
// tự ghép các mảnh này theo đúng bố cục màn thật (tiêu đề, bộ lọc, bảng, thẻ
// số liệu…) để nội dung thay vào không làm trang nhảy. Không dùng hook nên
// chạy được trong Server Component; vỏ trang quản trị (header, menu) vẫn giữ
// nguyên vì các `loading.tsx` nằm dưới `(app)/layout.tsx`.

/** Thẻ nền be có viền như `MonitorCard`/`InfoCard`/`ui.card`. */
export const skeletonCard = "rounded-lg border border-[#ddd5cb] bg-[#f3efe9]"
/** Thẻ nền trắng có viền như `cardClass` của khu vận hành. */
export const skeletonWhiteCard = "rounded-lg border border-[#ddd5cb] bg-white"

/**
 * Tiêu đề trang: h1 36px (`OpsPageHeader`, màn nội dung) hoặc 28px→36px
 * (`PageHeading` của khu giám sát, tổng quan, thông báo), kèm mô tả và nút.
 */
export function PageHeaderBones({
  titleWidth = "w-56",
  responsive = false,
  description = true,
  descriptionWidth = "w-80",
  actions = [],
  align = "start",
}: {
  titleWidth?: string
  /** Tiêu đề 28px trên di động, 36px từ `md` như `PageHeading`. */
  responsive?: boolean
  description?: boolean
  descriptionWidth?: string
  /** Độ rộng từng nút hành động dạng viên thuốc cao 44px. */
  actions?: string[]
  align?: "start" | "end"
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap justify-between gap-4",
        align === "end" ? "items-end" : "items-start"
      )}
    >
      <div className="grid min-w-0 gap-2">
        <div
          className={cn(
            "flex items-center",
            responsive ? "h-[35px] md:h-[45px]" : "h-[45px]"
          )}
        >
          <Bone
            className={cn(
              responsive ? "h-7 md:h-9" : "h-9",
              titleWidth,
              "max-w-full"
            )}
          />
        </div>
        {description && (
          <Bone className={cn("h-4 max-w-full", descriptionWidth)} />
        )}
      </div>
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((width, index) => (
            <Bone key={index} className={cn("h-11 rounded-full", width)} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Hàng chip lọc/tab bo tròn (`chipClass`, `FilterChip`). */
export function ChipRowBones({
  widths,
  height = "h-9",
  framed = false,
}: {
  widths: string[]
  height?: string
  /** Chip nằm trong khung viên thuốc trắng như bộ chọn kỳ thống kê. */
  framed?: boolean
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap gap-2",
        framed &&
          "w-fit gap-1 rounded-full border border-[#d8ccbe] bg-white p-1"
      )}
    >
      {widths.map((width, index) => (
        <Bone key={index} className={cn("rounded-full", height, width)} />
      ))}
    </div>
  )
}

/** Thanh tìm kiếm: ô nhập co giãn, tùy chọn ô chọn trạng thái và nút. */
export function SearchBarBones({
  select = false,
  buttonWidth = "w-28",
}: {
  select?: boolean
  buttonWidth?: string
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <Bone className="h-11 min-w-56 flex-1 rounded-lg" />
      {select && <Bone className="h-11 w-40 rounded-lg" />}
      <Bone className={cn("h-11 rounded-full", buttonWidth)} />
    </div>
  )
}

/** Mô tả một cột trong bảng khung chờ. */
export type SkeletonColumn = {
  /** Độ rộng khối chữ trong ô (lớp Tailwind). */
  width: string
  align?: "left" | "right"
  /** Ô có ảnh đại diện vuông bên trái (`OpsAvatar`, thumbnail banner). */
  media?: "avatar" | "avatar-sm" | "thumb"
  /** Ô hai dòng (tên + mã phụ). */
  twoLine?: boolean
  /** Ô hiển thị nhãn trạng thái. */
  badge?: boolean
  /** Ẩn tiêu đề cột (cột hành động chỉ có nhãn sr-only). */
  hideHead?: boolean
}

/**
 * Bảng khung chờ giữ đúng số cột, độ rộng tối thiểu và khoảng đệm của bảng
 * thật để thanh cuộn ngang và chiều cao hàng không đổi khi dữ liệu về.
 */
export function TableBones({
  columns,
  rows = 6,
  minWidth = "min-w-[720px]",
  cellPadding = "px-4 py-3",
  headClassName = "bg-[#fbf8f3]",
  rowClassName = "border-t border-[#ece5dc]",
}: {
  columns: SkeletonColumn[]
  rows?: number
  minWidth?: string
  cellPadding?: string
  headClassName?: string
  rowClassName?: string
}) {
  return (
    <div className="overflow-x-auto">
      <table aria-hidden="true" className={cn("w-full text-sm", minWidth)}>
        <thead className={headClassName}>
          <tr>
            {columns.map((column, index) => (
              <th key={index} className={cellPadding}>
                {!column.hideHead && (
                  <Bone
                    className={cn(
                      "h-3 w-16",
                      column.align === "right" && "ml-auto"
                    )}
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, row) => (
            <tr key={row} className={rowClassName}>
              {columns.map((column, index) => (
                <td key={index} className={cellPadding}>
                  <TableCellBone column={column} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TableCellBone({ column }: { column: SkeletonColumn }) {
  const right = column.align === "right" && "ml-auto"
  const text = column.badge ? (
    <Bone className={cn("h-6 rounded", column.width, right)} />
  ) : column.twoLine ? (
    <div className="grid min-w-0 flex-1 gap-1.5">
      <Bone className={cn("h-4", column.width, right)} />
      <Bone className={cn("h-3 w-16", right)} />
    </div>
  ) : (
    <Bone className={cn("h-4", column.width, right)} />
  )
  if (!column.media) return text
  const media =
    column.media === "thumb"
      ? "h-10 w-16"
      : column.media === "avatar-sm"
        ? "size-8"
        : "size-9"
  return (
    <div className="flex items-center gap-3">
      <Bone className={cn("shrink-0", media)} />
      {text}
    </div>
  )
}

/** Thanh phân trang: câu tóm tắt bên trái, hai nút trước/sau bên phải. */
export function PagerBones({ pill = false }: { pill?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Bone className="h-4 w-44" />
      <div className="flex gap-2">
        <Bone
          className={cn("h-9 w-20", pill ? "rounded-full" : "rounded-lg")}
        />
        <Bone
          className={cn("h-9 w-20", pill ? "rounded-full" : "rounded-lg")}
        />
      </div>
    </div>
  )
}

/** Tiêu đề thẻ (h2 18px hoặc 16px) kèm mô tả nhỏ. */
export function CardTitleBones({
  width = "w-40",
  small = false,
  subtitle = true,
}: {
  width?: string
  small?: boolean
  subtitle?: boolean
}) {
  return (
    <div className="grid gap-1.5">
      <Bone className={cn(small ? "h-5" : "h-6", width)} />
      {subtitle && <Bone className="h-3 w-48 max-w-full" />}
    </div>
  )
}

/** Danh sách nhãn–giá trị (`InfoRows`, `Row`, `dl` chi tiết tài khoản). */
export function InfoRowsBones({
  rows,
  divider = "divide-[#e6ddd2]",
}: {
  rows: number
  divider?: string
}) {
  return (
    <div className={cn("divide-y", divider)}>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-6 py-2.5"
        >
          <Bone className={cn("h-3.5", index % 2 ? "w-20" : "w-28")} />
          <Bone className={cn("h-3.5", index % 3 ? "w-32" : "w-24")} />
        </div>
      ))}
    </div>
  )
}

/** Ô số liệu (`KpiTile`, `InfoTile`, `Metric`): nhãn nhỏ và giá trị đậm. */
export function StatTileBones({
  valueHeight = "h-6",
  note = false,
  className = "rounded-lg border border-[#ece5dc] bg-[#fbf8f3] px-4 py-3",
}: {
  valueHeight?: string
  note?: boolean
  className?: string
}) {
  return (
    <div className={cn("grid gap-2", className)}>
      <Bone className="h-3 w-24" />
      <Bone className={cn("w-32 max-w-full", valueHeight)} />
      {note && <Bone className="h-3 w-20" />}
    </div>
  )
}

/** Đường dẫn breadcrumb nhỏ phía trên tiêu đề trang chi tiết. */
export function BreadcrumbBones({
  widths = ["w-20", "w-28"],
}: {
  widths?: string[]
}) {
  return (
    <div className="flex items-center gap-1.5">
      {widths.map((width, index) => (
        <Bone key={index} className={cn("h-3", width)} />
      ))}
    </div>
  )
}

/** Ô nhập của form đăng nhập: nhãn nhỏ và ô cao 48px. */
export function AuthFieldBones({
  labelWidth = "w-20",
}: {
  labelWidth?: string
}) {
  return (
    <div className="grid gap-1.5">
      <Bone className={cn("h-3.5", labelWidth)} />
      <Bone className="h-12 rounded-md" />
    </div>
  )
}

/** Khối trống viền đứt (gợi ý chọn mục ở cột bên phải). */
export function EmptyHintBones({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "grid justify-items-center gap-2 rounded-lg border border-dashed border-[#d8ccbe] bg-[#fbf8f3] px-5 py-8",
        className
      )}
    >
      <Bone className="h-4 w-40" />
      <Bone className="h-3 w-56 max-w-full" />
    </div>
  )
}

/** Đoạn chữ nhiều dòng có tiêu đề nhỏ (nội dung khiếu nại, mô tả…). */
export function TextBlockBones({
  lines = 3,
  heading = true,
}: {
  lines?: number
  heading?: boolean
}) {
  return (
    <div className="grid gap-2">
      {heading && <Bone className="h-4 w-28" />}
      <BoneLines lines={lines} />
    </div>
  )
}

/** Bố cục thẻ chung có nội dung tùy ý. */
export function CardBones({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return <div className={cn(skeletonCard, "p-5", className)}>{children}</div>
}
