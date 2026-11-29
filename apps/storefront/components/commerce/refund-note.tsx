import { Wallet } from "lucide-react"
import { useTranslations } from "next-intl"

import { Link } from "@/i18n/navigation"

import { formatDateTime, formatMoney } from "./commerce-helpers"
import type { OrderRefund } from "./commerce-types"

// Hoàn tiền luôn vào Ví Anhà của người mua với mọi phương thức (R-15).

export function RefundNote({ refund }: { refund: OrderRefund }) {
  const t = useTranslations("commerce.refund")
  if (refund.status === "Khong") return null
  return (
    <div className="flex items-start gap-3 rounded-sm border border-[#cfe3d8] bg-[#f4faf6] p-3 text-xs">
      <Wallet size={16} aria-hidden className="mt-0.5 text-[#247456]" />
      <div className="space-y-1">
        <p className="font-semibold">
          {t(`status.${refund.status}`, {
            amount: formatMoney(refund.amount),
          })}
        </p>
        {refund.refundedAt && (
          <p className="text-[#6b6863]">
            {t("refundedAt", { time: formatDateTime(refund.refundedAt) })}
          </p>
        )}
        {refund.claimDeadlineAt && refund.status === "ChoKichHoatVi" && (
          <p className="text-[#6b6863]">
            {t("claimDeadline", {
              time: formatDateTime(refund.claimDeadlineAt),
            })}
          </p>
        )}
        <Link
          href="/wallet"
          className="font-semibold text-[#247456] hover:underline"
        >
          {t("openWallet")}
        </Link>
      </div>
    </div>
  )
}
