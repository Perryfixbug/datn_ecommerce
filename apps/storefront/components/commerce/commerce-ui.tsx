import { ChevronLeft, ChevronRight } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { Link } from "@/i18n/navigation"

import { safeImageUrl, storeInitials } from "./commerce-helpers"

// Thành phần giao diện nhỏ dùng chung cho giỏ hàng, đặt hàng và đơn hàng.

const STEPS = ["cart", "voucher", "address", "payment"] as const
type Step = (typeof STEPS)[number]

export function CheckoutSteps({ current }: { current: Step }) {
  const t = useTranslations("commerce.steps")
  const active = STEPS.indexOf(current)
  return (
    <nav aria-label={t("label")} className="text-xs text-[#6b6863]">
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {STEPS.map((step, index) => {
          const label = `${index + 1}. ${t(step)}`
          return (
            <li key={step} className="flex items-center gap-3">
              {index > 0 && <ChevronRight size={12} aria-hidden />}
              {index === active ? (
                <strong
                  aria-current="step"
                  className="font-semibold text-[#247456]"
                >
                  {label}
                </strong>
              ) : step === "cart" && index < active ? (
                <Link href="/cart" className="hover:text-[#247456]">
                  {label}
                </Link>
              ) : (
                <span>{label}</span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export function StoreBadge({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid size-7 shrink-0 place-items-center rounded-full bg-[#e3efe8] text-[10px] font-semibold text-[#247456]"
    >
      {storeInitials(name)}
    </span>
  )
}

export function LineThumb({
  src,
  size = "md",
}: {
  src?: string | null
  size?: "sm" | "md"
}) {
  const url = safeImageUrl(src)
  const box = size === "sm" ? "size-12" : "size-[72px] md:size-[104px]"
  return (
    <div
      aria-hidden
      className={`${box} shrink-0 rounded-sm bg-[#e6ded3] bg-cover bg-center`}
      style={url ? { backgroundImage: `url(${JSON.stringify(url)})` } : {}}
    />
  )
}

export function SummaryRow({
  label,
  value,
  strong = false,
}: {
  label: ReactNode
  value: ReactNode
  strong?: boolean
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 ${strong ? "border-t border-[#ddd5cb] pt-3" : ""}`}
    >
      <dt className={strong ? "font-semibold text-[#252821]" : ""}>{label}</dt>
      <dd
        className={
          strong
            ? "text-xl font-bold text-[#b42318]"
            : "font-semibold text-[#252821]"
        }
      >
        {value}
      </dd>
    </div>
  )
}

export function SummaryCard({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <aside className="space-y-4 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] p-5 lg:sticky lg:top-6">
      <h2 className="text-lg font-semibold text-[#252821]">{title}</h2>
      {children}
    </aside>
  )
}

export const pillButton =
  "inline-flex h-11 items-center justify-center rounded-full bg-[#65be9c] px-6 text-sm font-semibold text-[#163a2d] transition hover:bg-[#58b08f] disabled:cursor-not-allowed disabled:opacity-50"

export const outlineButton =
  "inline-flex h-11 items-center justify-center rounded-full border border-[#247456] bg-transparent px-5 text-sm font-semibold text-[#247456] transition hover:bg-[#e3efe8] disabled:cursor-not-allowed disabled:opacity-50"

export function BackLink({
  href,
  children,
}: {
  href: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-xs font-semibold text-[#247456] hover:underline"
    >
      <ChevronLeft size={14} aria-hidden />
      {children}
    </Link>
  )
}

export function LoadError({
  message,
  retry,
}: {
  message: string
  retry?: () => void
}) {
  const t = useTranslations("commerce.common")
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] p-4 text-sm text-[#252821]"
    >
      <span>{message}</span>
      {retry && (
        <button
          type="button"
          className="font-semibold text-[#247456] underline"
          onClick={retry}
        >
          {t("retry")}
        </button>
      )}
    </div>
  )
}
