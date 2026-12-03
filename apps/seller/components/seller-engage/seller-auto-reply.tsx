"use client"

import {
  getSellerAutoReplyGetAutoReplyQueryKey,
  useSellerAutoReplyGetAutoReply,
  useSellerAutoReplySetAutoReply,
  type SellerAutoReplyGetAutoReplyQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  sellerButton,
  sellerField,
} from "@/components/seller/seller-ui"

import { autoReplyInput } from "./seller-engage-helpers"
import { EngageLoading, formatDateTime } from "./seller-engage-ui"

const MESSAGE_MAX = shop.sellerAutoReplySetAutoReplyBodyMessageMax

/** S-037: cấu hình trả lời tự động theo gian hàng (R-18, R-23). */
export function AutoReplyPanel({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerEngage.autoReply")
  const query = useSellerAutoReplyGetAutoReply(storeId, {
    query: { retry: false },
  })
  return (
    <SellerCard
      title={t("title")}
      description={t("description")}
      action={
        query.data && (
          <SellerBadge tone={query.data.enabled ? "green" : "neutral"}>
            {query.data.enabled ? t("statusOn") : t("statusOff")}
          </SellerBadge>
        )
      }
    >
      {query.isPending ? (
        <EngageLoading />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <AutoReplyForm
          key={query.data.updatedAt ?? "new"}
          storeId={storeId}
          current={query.data}
        />
      )}
    </SellerCard>
  )
}

function AutoReplyForm({
  storeId,
  current,
}: {
  storeId: string
  current: SellerAutoReplyGetAutoReplyQueryResult
}) {
  const t = useTranslations("sellerEngage.autoReply")
  const locale = useLocale()
  const errorText = useSellerMutationErrorMessage()
  const client = useQueryClient()
  const id = useId()
  const [enabled, setEnabled] = useState(current.enabled)
  const [message, setMessage] = useState(current.message ?? "")
  const [error, setError] = useState<string>()
  const save = useSellerAutoReplySetAutoReply({
    mutation: {
      onSuccess: (data) => {
        client.setQueryData(
          getSellerAutoReplyGetAutoReplyQueryKey(storeId),
          data
        )
        toast.success(t("saved"))
      },
      onError: (failure) => setError(errorText(failure, t("saveFailed"))),
    },
  })

  return (
    <form
      method="post"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        const result = autoReplyInput(enabled, message, MESSAGE_MAX)
        if (!result.ok) {
          setError(t(result.error, { max: MESSAGE_MAX }))
          return
        }
        setError(undefined)
        save.mutate({ storeId, data: result.value })
      }}
    >
      <label className="flex items-center gap-3 text-sm font-semibold text-[#252821]">
        <input
          type="checkbox"
          checked={enabled}
          disabled={save.isPending}
          className="size-4 accent-[#247456]"
          onChange={(event) => setEnabled(event.target.checked)}
        />
        {t("enabled")}
      </label>
      <div className="space-y-1.5">
        <label htmlFor={id} className={sellerField.label}>
          {t("message")}
        </label>
        <textarea
          id={id}
          value={message}
          maxLength={MESSAGE_MAX}
          placeholder={t("placeholder")}
          disabled={save.isPending}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
          className={sellerField.textarea}
          onChange={(event) => setMessage(event.target.value)}
        />
        <p
          id={`${id}-hint`}
          role={error ? "alert" : undefined}
          className={error ? sellerField.error : sellerField.hint}
        >
          {error ??
            t("hint", { count: message.trim().length, max: MESSAGE_MAX })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className={sellerButton.primary}
          disabled={save.isPending}
        >
          {save.isPending ? t("saving") : t("save")}
        </button>
        {current.updatedAt && (
          <span className={sellerField.hint}>
            {t("updatedAt", {
              date: formatDateTime(current.updatedAt, locale),
            })}
          </span>
        )}
      </div>
    </form>
  )
}
