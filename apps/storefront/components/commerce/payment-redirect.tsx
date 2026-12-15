"use client"

import { ExternalLink } from "lucide-react"
import { useTranslations } from "next-intl"

import { Link } from "@/i18n/navigation"

/**
 * Hiện trong lúc trình duyệt đang chuyển sang VNPay. Khi mạng không tới được VNPay,
 * trình duyệt giữ nguyên trang cũ và chờ (trông như bị đơ); khối này cho biết đang
 * chuyển, kèm link mở thủ công và gợi ý kiểm tra mạng, đồng thời nơi gọi khóa nút để
 * không tạo trùng giao dịch.
 */
export function PaymentRedirect({
  url,
  orderCode,
}: {
  url: string
  orderCode?: string
}) {
  const t = useTranslations("commerce.paymentRedirect")
  return (
    <div
      role="status"
      className="grid gap-2 rounded-sm border border-[#d8ccbe] bg-[#f3efe9] p-4 text-sm text-[#252821]"
    >
      <p className="font-semibold">{t("title")}</p>
      {orderCode && <p>{t("orderCreated", { code: orderCode })}</p>}
      <p className="text-[#6b6863]">{t("hint")}</p>
      <a
        href={url}
        className="inline-flex items-center gap-1 font-semibold text-[#247456] underline"
      >
        {t("open")}
        <ExternalLink aria-hidden className="size-3.5" />
      </a>
      {orderCode && (
        <Link href="/orders" className="font-semibold text-[#247456] underline">
          {t("viewOrders")}
        </Link>
      )}
    </div>
  )
}
