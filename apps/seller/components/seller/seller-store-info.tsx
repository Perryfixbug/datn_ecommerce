"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  getSellerStoresGetStoreQueryKey,
  getSellerStoresListQueryKey,
  useSellerStoreSubmissionSubmit,
  useSellerStoresGetStore,
  useSellerStoresUpdateStore,
} from "@shared/api-client/shop"
import { MediaUpload } from "@shared/ui/components/media-upload"
import { useQueryClient } from "@tanstack/react-query"
import { Store } from "lucide-react"
import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import {
  OwnerProfileLink,
  OwnerProfileRequiredNotice,
} from "./owner-profile-fields"
import {
  storeInfoFormSchema,
  toStoreInfoFormValues,
  toStoreUpdateRequest,
  type SellerStoreDetails,
  type StoreInfoFormValues,
} from "./seller-forms"
import {
  canSubmitVerification,
  getSellerErrorInfo,
  parseStoreId,
  storeStatusTone,
  verificationTone,
} from "./seller-helpers"
import {
  SellerQueryError,
  SellerSelectStore,
  useSellerMutationErrorMessage,
} from "./seller-query-state"
import { SellerStoreStatusControl } from "./seller-store-status-control"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "./seller-ui"
import { useSellerUpload } from "./use-seller-upload"

const FORM_ID = "seller-store-info-form"

export function SellerStoreInfo() {
  const t = useTranslations("seller")
  const storeId = parseStoreId(useSearchParams().get("store"))
  const store = useSellerStoresGetStore(storeId ?? "", {
    query: { enabled: Boolean(storeId) },
  })

  if (storeId && store.data)
    return <StoreInfoContent storeId={storeId} store={store.data} />

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("storeInfo.title")}
        description={t("storeInfo.description")}
      />
      {!storeId && <SellerSelectStore />}
      {storeId && store.isPending && (
        <div className="space-y-4" aria-busy="true">
          <SellerSkeleton className="h-48" />
          <SellerSkeleton className="h-72" />
        </div>
      )}
      {store.isError && (
        <SellerQueryError error={store.error} onRetry={() => store.refetch()} />
      )}
    </section>
  )
}

function StoreInfoContent({
  storeId,
  store,
}: {
  storeId: string
  store: SellerStoreDetails
}) {
  const t = useTranslations("seller")
  const tError = useTranslations("seller.errors")
  const queryClient = useQueryClient()
  const errorMessage = useSellerMutationErrorMessage()
  const form = useForm<StoreInfoFormValues>({
    resolver: zodResolver(storeInfoFormSchema),
    defaultValues: toStoreInfoFormValues(store),
  })
  const { register, handleSubmit, formState, reset, setError, control } = form
  const upload = useSellerUpload({ storeCode: store.code })

  // Đồng bộ lại form khi dữ liệu máy chủ đổi (sau lưu hoặc đổi cửa hàng).
  useEffect(() => {
    reset(toStoreInfoFormValues(store))
  }, [store, reset])

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: getSellerStoresGetStoreQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerStoresListQueryKey(),
      }),
    ])

  const update = useSellerStoresUpdateStore({
    mutation: {
      onSuccess: async (data) => {
        queryClient.setQueryData(getSellerStoresGetStoreQueryKey(storeId), data)
        toast.success(t("storeInfo.saved"))
        await invalidate()
      },
      onError: (error) => {
        const { fieldErrors } = getSellerErrorInfo(error)
        for (const field of ["name", "description", "imageUrl"] as const)
          if (fieldErrors[field])
            setError(field, { type: "server", message: fieldErrors[field] })
        toast.error(errorMessage(error, t("storeInfo.saveFailed")))
      },
    },
  })
  const [ownerRequired, setOwnerRequired] = useState(false)
  const submission = useSellerStoreSubmissionSubmit({
    mutation: {
      onMutate: () => setOwnerRequired(false),
      onSuccess: async () => {
        toast.success(t("stores.submitted"))
        await invalidate()
      },
      onError: (error) => {
        // Thiếu hồ sơ chủ (thuế, CCCD): dẫn sang trang hồ sơ chủ.
        if (getSellerErrorInfo(error).code === "OWNER_PROFILE_REQUIRED") {
          setOwnerRequired(true)
          toast.error(t("ownerProfile.required"))
          return
        }
        toast.error(errorMessage(error, t("stores.submitFailed")))
      },
    },
  })

  const errorText = (message?: string) =>
    message
      ? tError.has(message as "required")
        ? tError(message as "required")
        : message
      : undefined
  const nameLength = useWatch({ control, name: "name" }).length
  const imageUrl = useWatch({ control, name: "imageUrl" }).trim()

  const onSubmit = handleSubmit((values) =>
    update.mutate({ storeId, data: toStoreUpdateRequest(values) })
  )

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("storeInfo.title")}
        description={t("storeInfo.description")}
        actions={
          <>
            <button
              type="button"
              className={sellerButton.outline}
              disabled={!formState.isDirty || update.isPending}
              onClick={() => reset(toStoreInfoFormValues(store))}
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              form={FORM_ID}
              className={sellerButton.primary}
              disabled={update.isPending}
            >
              {update.isPending ? t("common.saving") : t("common.save")}
            </button>
          </>
        }
      />

      <div className="overflow-hidden rounded-lg bg-[#f3efe9]">
        <div className="h-28 bg-[linear-gradient(120deg,#e9dccb,#d7c3a8_55%,#c9ad8c)] md:h-36" />
        <div className="flex flex-wrap items-end gap-4 px-5 pb-5">
          <div className="-mt-12 grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-[#f3efe9] bg-[#e6ddd1] text-[#8a7560]">
            {/^https:\/\//.test(imageUrl) ? (
              // Ảnh do người bán nhập, không qua cấu hình domain của next/image.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" className="size-full object-cover" />
            ) : (
              <Store size={32} aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">{store.name}</h2>
              <SellerBadge tone={verificationTone(store.verificationStatus)}>
                {t(`verification.${store.verificationStatus}`)}
              </SellerBadge>
              <SellerBadge tone={storeStatusTone(store.status)}>
                {t(`status.${store.status}`)}
              </SellerBadge>
            </div>
            <p className="text-sm text-[#6b6863]">
              {store.code
                ? t("stores.code", { code: store.code })
                : t("stores.codePending")}{" "}
              · {store.province}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form id={FORM_ID} onSubmit={onSubmit} noValidate className="space-y-6">
          <SellerCard title={t("storeInfo.basic")}>
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <label htmlFor="store-name" className={sellerField.label}>
                  {t("storeInfo.name")}{" "}
                  <span className="text-[#b42318]">*</span>
                </label>
                <div className="relative">
                  <input
                    id="store-name"
                    className={`${sellerField.input} pr-16`}
                    aria-invalid={Boolean(formState.errors.name)}
                    aria-describedby="store-name-error"
                    {...register("name")}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[#8a847c]">
                    {nameLength}/100
                  </span>
                </div>
                <p id="store-name-error" className={sellerField.error}>
                  {errorText(formState.errors.name?.message)}
                </p>
              </div>
              <div className="grid gap-1.5">
                <label
                  htmlFor="store-description"
                  className={sellerField.label}
                >
                  {t("storeInfo.descriptionLabel")}
                </label>
                <textarea
                  id="store-description"
                  rows={4}
                  className={sellerField.textarea}
                  aria-invalid={Boolean(formState.errors.description)}
                  aria-describedby="store-description-error"
                  {...register("description")}
                />
                <p id="store-description-error" className={sellerField.error}>
                  {errorText(formState.errors.description?.message)}
                </p>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="store-image" className={sellerField.label}>
                  {t("storeInfo.imageUrl")}
                </label>
                <Controller
                  control={control}
                  name="imageUrl"
                  render={({ field }) => (
                    <MediaUpload
                      {...upload}
                      id="store-image"
                      label={t("storeInfo.imageUrl")}
                      hideLabel
                      hint={t("storeInfo.imageHint")}
                      purpose="store-image"
                      value={field.value || null}
                      onChange={(next) => field.onChange(next ?? "")}
                      disabled={update.isPending}
                      aria-invalid={Boolean(formState.errors.imageUrl)}
                      aria-describedby="store-image-error"
                    />
                  )}
                />
                <p id="store-image-error" className={sellerField.error}>
                  {errorText(formState.errors.imageUrl?.message)}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <ReadOnlyField
                  id="store-code"
                  label={t("storeInfo.code")}
                  value={store.code ?? t("stores.codePending")}
                />
                <ReadOnlyField
                  id="store-phone"
                  label={t("storeInfo.phone")}
                  value={store.phone}
                />
              </div>
            </div>
          </SellerCard>

          <SellerCard
            title={t("storeInfo.pickup")}
            description={t("storeInfo.pickupHint")}
          >
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <ReadOnlyField
                  id="store-province"
                  label={t("storeInfo.province")}
                  value={store.province}
                />
                <ReadOnlyField
                  id="store-ward"
                  label={t("storeInfo.ward")}
                  value={store.ward}
                />
              </div>
              <ReadOnlyField
                id="store-address"
                label={t("storeInfo.address")}
                value={store.address}
              />
              <p className={sellerField.hint}>{t("storeInfo.readOnlyHint")}</p>
            </div>
          </SellerCard>
        </form>

        <aside className="space-y-6">
          <SellerCard
            title={t("storeInfo.verification")}
            action={
              <SellerBadge tone={verificationTone(store.verificationStatus)}>
                {t(`verification.${store.verificationStatus}`)}
              </SellerBadge>
            }
          >
            <div className="space-y-3 text-sm">
              <p className="text-[#6b6863]">
                {t(`storeInfo.verificationHint.${store.verificationStatus}`)}
              </p>
              {store.verificationStatus === "TuChoi" && (
                <SellerNotice tone="red">
                  {store.rejectionReason
                    ? t("stores.rejectedNote", {
                        reason: store.rejectionReason,
                      })
                    : t("stores.rejectedNoReason")}
                </SellerNotice>
              )}
              {canSubmitVerification(store.verificationStatus) && (
                <button
                  type="button"
                  className={sellerButton.small}
                  disabled={submission.isPending}
                  onClick={() => submission.mutate({ storeId })}
                >
                  {submission.isPending
                    ? t("stores.submitting")
                    : store.verificationStatus === "TuChoi"
                      ? t("stores.resubmit")
                      : t("stores.submit")}
                </button>
              )}
              {ownerRequired && <OwnerProfileRequiredNotice />}
              {store.verificationStatus !== "DaXacMinh" && (
                <div>
                  <OwnerProfileLink />
                </div>
              )}
            </div>
          </SellerCard>
          <SellerCard title={t("storeInfo.statusTitle")}>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-[#6b6863]">
                  {t("storeInfo.statusHint")}
                </span>
                <SellerBadge tone={storeStatusTone(store.status)}>
                  {t(`status.${store.status}`)}
                </SellerBadge>
              </div>
              <SellerStoreStatusControl storeId={storeId} store={store} />
            </div>
          </SellerCard>
        </aside>
      </div>
    </section>
  )
}

function ReadOnlyField({
  id,
  label,
  value,
}: {
  id: string
  label: string
  value: string
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={sellerField.label}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        readOnly
        disabled
        className={sellerField.input}
      />
    </div>
  )
}
