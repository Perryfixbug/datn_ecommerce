import type { ReactNode } from "react"

// Khung trang xác thực người mua: cột form 416px căn giữa (frame
// buyer/dang-nhap, dang-ky, quen-mat-khau). Trang xác thực người bán nằm ở
// apps/seller.
export function AuthFrame({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-[448px] px-4 py-[clamp(3rem,8vw,7.5rem)]">
      <header className="mb-5 text-center">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight text-[#252821]">
          {title}
        </h1>
        {subtitle && <p className="mt-2 text-sm text-[#6b6863]">{subtitle}</p>}
      </header>
      {children}
    </div>
  )
}
