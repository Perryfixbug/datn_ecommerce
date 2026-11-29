"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getShopSupportCasesListSupportCasesQueryKey,
  useShopSupportSubmissionsCreateComplaint,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import { BackLink } from "@/components/commerce/commerce-ui"
import { useRouter } from "@/i18n/navigation"

import {
  caseHref,
  complaintInput,
  isBigintId,
  parseUrlList,
  readEngageError,
  validText,
} from "./engage-helpers"
import {
  engageField,
  engagePill,
  FieldHint,
  useEngageErrorText,
} from "./engage-ui"
import { UrlListField } from "./url-list-field"

const CONTENT_MAX = shop.shopSupportSubmissionsCreateComplaintBodyContentMax
const URL_LIMITS = {
  max: shop.shopSupportSubmissionsCreateComplaintBodyEvidenceUrlsMax,
  itemMax: shop.shopSupportSubmissionsCreateComplaintBodyEvidenceUrlsItemMax,
  pattern: shop.shopSupportSubmissionsCreateComplaintBodyEvidenceUrlsItemRegExp,
}

/**
 * Gửi khiếu nại về đơn hàng của chính người mua (POST /complaints). Mở từ chi
 * tiết đơn qua /support/new?orderId=&storeId=. Không thay thế yêu cầu hoàn hàng.
 */
export function ComplaintForm({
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
  const [urlText, setUrlText] = useState("")
  const [formError, setFormError] = useState<string>()
  const urls = parseUrlList(urlText, URL_LIMITS)
  const create = useShopSupportSubmissionsCreateComplaint({
    mutation: {
      onSuccess: async (result) => {
        toast.success(t("success"))
        await client.invalidateQueries({
          queryKey: getShopSupportCasesListSupportCasesQueryKey(),
        })
        router.push(caseHref(result.caseId))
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
  const valid = orderOk && storeOk && validText(content, CONTENT_MAX) && urls.ok

  return (
    <section className="anha-shop-width min-h-[480px] space-y-5 py-8 text-[#252821]">
      <BackLink href="/support">{t("back")}</BackLink>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {t("title")}
      </h1>
      <p className="max-w-2xl text-sm text-[#6b6863]">{t("intro")}</p>
      <form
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
              evidenceUrls: urls.urls,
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
          <UrlListField
            label={t("evidence")}
            value={urlText}
            onChange={setUrlText}
            max={URL_LIMITS.max}
            result={urls}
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
