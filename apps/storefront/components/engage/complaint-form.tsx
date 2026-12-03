"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getShopSupportCasesListSupportCasesQueryKey,
  useBuyerOrdersGetBuyerOrderByCode,
  useShopSupportSubmissionsCreateComplaint,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { casePath } from "@shared/ui/lib/public-refs"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import { BackLink } from "@/components/commerce/commerce-ui"
import { BuyerMediaUploadList } from "@/components/media/buyer-media-upload"
import { useRouter } from "@/i18n/navigation"

import {
  complaintInput,
  isBigintId,
  readEngageError,
  urlListValid,
  validText,
} from "./engage-helpers"
import {
  engageField,
  engagePill,
  FieldHint,
  useEngageErrorText,
} from "./engage-ui"

const CONTENT_MAX = shop.shopSupportSubmissionsCreateComplaintBodyContentMax
const URL_LIMITS = {
  max: shop.shopSupportSubmissionsCreateComplaintBodyEvidenceUrlsMax,
  itemMax: shop.shopSupportSubmissionsCreateComplaintBodyEvidenceUrlsItemMax,
  pattern: shop.shopSupportSubmissionsCreateComplaintBodyEvidenceUrlsItemRegExp,
}

/**
 * Gửi khiếu nại về đơn hàng của chính người mua (POST /complaints). Mở kèm đơn
 * qua /support/new?order=<mã đơn shop>: tra đơn theo mã để điền sẵn id đơn và
 * gian hàng, URL không chứa id. Không thay thế yêu cầu hoàn hàng.
 */
export function ComplaintForm({ orderCode }: { orderCode?: string }) {
  const t = useTranslations("engage.complaint")
  const order = useBuyerOrdersGetBuyerOrderByCode(orderCode ?? "", {
    query: { enabled: Boolean(orderCode), retry: false },
  })
  if (orderCode && order.isPending)
    return (
      <section className="anha-shop-width min-h-[480px] py-8 text-[#252821]">
        <p role="status" className="text-sm text-[#6b6863]">
          {t("loadingOrder")}
        </p>
      </section>
    )
  // Tra cứu lỗi (không phải đơn của mình, mã sai) thì mở form trống.
  return (
    <ComplaintFields
      orderId={order.data?.orderId}
      storeId={order.data?.storeId}
    />
  )
}

function ComplaintFields({
  orderId: initialOrderId = "",
  storeId: initialStoreId = "",
}: {
  orderId?: string
  storeId?: string
}) {
  const t = useTranslations("engage.complaint")
  const errorText = useEngageErrorText()
  const client = useQueryClient()
  const router = useRouter()
  const id = useId()
  const [orderId, setOrderId] = useState(initialOrderId)
  const [storeId, setStoreId] = useState(initialStoreId)
  const [content, setContent] = useState("")
  const [urls, setUrls] = useState<string[]>([])
  const [formError, setFormError] = useState<string>()
  const urlsOk = urlListValid(urls, URL_LIMITS)
  const create = useShopSupportSubmissionsCreateComplaint({
    mutation: {
      onSuccess: async (result) => {
        toast.success(t("success"))
        await client.invalidateQueries({
          queryKey: getShopSupportCasesListSupportCasesQueryKey(),
        })
        router.push(casePath(result.caseCode))
      },
      onError: (error) => {
        const parsed = readEngageError(error)
        if (parsed.kind === "unauthorized") return
        setFormError(
          parsed.kind === "notOpen" ? t("notFound") : errorText(error)
        )
      },
    },
  })
  const orderOk = isBigintId(orderId)
  const storeOk = !storeId.trim() || isBigintId(storeId)
  const valid = orderOk && storeOk && validText(content, CONTENT_MAX) && urlsOk

  return (
    <section className="anha-shop-width min-h-[480px] space-y-5 py-8 text-[#252821]">
      <BackLink href="/support">{t("back")}</BackLink>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {t("title")}
      </h1>
      <p className="max-w-2xl text-sm text-[#6b6863]">{t("intro")}</p>
      <form
        method="post"
        noValidate
        className="max-w-2xl space-y-4 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) return
          setFormError(undefined)
          create.mutate({
            data: complaintInput({
              orderId,
              storeId,
              content,
              evidenceUrls: urls,
            }),
          })
        }}
      >
        <fieldset disabled={create.isPending} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor={`${id}-order`}
                className="block text-sm font-medium"
              >
                {t("orderId")}
              </label>
              <input
                id={`${id}-order`}
                inputMode="numeric"
                required
                value={orderId}
                aria-invalid={Boolean(orderId) && !orderOk}
                className={engageField}
                onChange={(event) => setOrderId(event.target.value)}
              />
              {orderId && !orderOk && (
                <FieldHint error>{t("invalidId")}</FieldHint>
              )}
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor={`${id}-store`}
                className="block text-sm font-medium"
              >
                {t("storeId")}
              </label>
              <input
                id={`${id}-store`}
                inputMode="numeric"
                value={storeId}
                aria-invalid={!storeOk}
                className={engageField}
                onChange={(event) => setStoreId(event.target.value)}
              />
              <FieldHint error={!storeOk}>
                {storeOk ? t("storeHint") : t("invalidId")}
              </FieldHint>
            </div>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor={`${id}-content`}
              className="block text-sm font-medium"
            >
              {t("content")}
            </label>
            <textarea
              id={`${id}-content`}
              required
              rows={5}
              maxLength={CONTENT_MAX}
              value={content}
              className={engageField}
              onChange={(event) => setContent(event.target.value)}
            />
            <FieldHint>
              {t("counter", { count: content.trim().length, max: CONTENT_MAX })}
            </FieldHint>
          </div>
          {/* Hồ sơ chưa có mã: ảnh vào thư mục tạm, API chuyển khi tạo hồ sơ. */}
          <BuyerMediaUploadList
            purpose="evidence"
            label={t("evidence")}
            value={urls}
            onChange={setUrls}
            max={URL_LIMITS.max}
            disabled={create.isPending}
            invalid={!urlsOk}
          />
        </fieldset>
        {formError && <FieldHint error>{formError}</FieldHint>}
        <div className="flex justify-end">
          <button
            type="submit"
            className={engagePill}
            disabled={!valid || create.isPending}
          >
            {create.isPending ? t("submitting") : t("submit")}
          </button>
        </div>
      </form>
    </section>
  )
}
