"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  getSellerStoresGetStoreQueryKey,
  getSellerStoresListQueryKey,
  useSellerStoresCancelInfoChange,
  useSellerStoresRequestInfoChange,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { useFormatter, useTranslations } from "next-intl"
import { useEffect, useId, useMemo, useState } from "react"
import { useForm, useWatch, type FieldPath } from "react-hook-form"
import { toast } from "sonner"

import { useSellerFieldErrorText } from "./owner-profile-fields"
import {
  storeInfoChangeFormSchema,
  toStoreInfoChangeFormValues,
  toStoreInfoChangeRequest,
  type SellerStoreDetails,
  type StoreInfoChangeFormValues,
} from "./seller-forms"
import { getSellerErrorInfo } from "./seller-helpers"
import { useSellerMutationErrorMessage } from "./seller-query-state"
import {
  SellerCard,
  SellerNotice,
  sellerButton,
  sellerField,
} from "./seller-ui"
import {
  StoreFormField,
  StoreLocationFields,
  useStoreLocationCodes,
} from "./store-location-fields"

const CHANGE_FIELDS = [
  "name",
  "phone",
  "provinceCode",
  "wardCode",
  "detail",
] as const satisfies readonly FieldPath<StoreInfoChangeFormValues>[]

/**
 * Khóa remount thẻ khi dữ liệu máy chủ đổi (áp dụng ngay hoặc yêu cầu mới),
 * để form điền lại từ giá trị hiện tại thay vì giữ bản nháp đã gửi.
 */
export function storeInfoChangeKey(store: SellerStoreDetails) {
  return [
    store.storeId,
    store.name,
    store.phone,
    store.province,
    store.ward,
    store.address,
    store.infoChange?.changeId ?? "",
    store.infoChange?.status ?? "",
  ].join("|")
}

/**
 * Tên, SĐT và địa chỉ lấy hàng. Cửa hàng đã xác minh gửi yêu cầu để sàn duyệt
 * (vẫn bán với thông tin cũ trong lúc chờ); cửa hàng chưa xác minh áp dụng ngay;
 * hồ sơ đang chờ duyệt hoặc cửa hàng bị khóa thì không sửa được.
 */
export function StoreInfoChangeCard({
  storeId,
  store,
}: {
  storeId: string
  store: SellerStoreDetails
}) {
  const t = useTranslations("seller.storeInfo")
  const tChange = useTranslations("seller.storeInfo.infoChange")
  const tNew = useTranslations("seller.storeNew")
  const format = useFormatter()
  const errorText = useSellerFieldErrorText()
  const errorMessage = useSellerMutationErrorMessage()
  const queryClient = useQueryClient()
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`
  const [formError, setFormError] = useState("")

  const { provinceCode: initialProvince, wardCode: initialWard } =
    useStoreLocationCodes(store.province, store.ward)
  const defaults = useMemo(
    () =>
      toStoreInfoChangeFormValues(store, {
        provinceCode: initialProvince,
        wardCode: initialWard,
      }),
    [store, initialProvince, initialWard]
  )
  const form = useForm<StoreInfoChangeFormValues>({
    resolver: zodResolver(storeInfoChangeFormSchema),
    defaultValues: defaults,
  })
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    control,
    formState: { errors, isSubmitted },
  } = form

  // Mã tỉnh/phường tra được sau khi danh sách tải xong; giữ ô người bán đã sửa.
  useEffect(() => {
    reset(defaults, { keepDirtyValues: true })
  }, [defaults, reset])

  const [provinceCode, wardCode] = useWatch({
    control,
    name: ["provinceCode", "wardCode"],
  })
  const selectOptions = { shouldDirty: true, shouldValidate: isSubmitted }

  const underReview = store.verificationStatus === "ChoDuyet"
  const locked = store.status === "BiKhoa"
  const needsReview = store.verificationStatus === "DaXacMinh"
  const pending =
    store.infoChange?.status === "ChoDuyet" ? store.infoChange : null
  const rejected =
    store.infoChange?.status === "TuChoi" ? store.infoChange : null

  const applyResult = async (data: SellerStoreDetails) => {
    queryClient.setQueryData(getSellerStoresGetStoreQueryKey(storeId), data)
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getSellerStoresGetStoreQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerStoresListQueryKey(),
      }),
    ])
  }

  const request = useSellerStoresRequestInfoChange({
    mutation: {
      onSuccess: async (data) => {
        toast.success(
          data.infoChange?.status === "ChoDuyet"
            ? tChange("sent")
            : tChange("applied")
        )
        await applyResult(data)
      },
      onError: (error) => {
        const info = getSellerErrorInfo(error)
        for (const field of CHANGE_FIELDS)
          if (info.fieldErrors[field])
            setError(field, {
              type: "server",
              message: info.fieldErrors[field],
            })
        let message: string
        switch (info.code) {
          case "INVALID_ADDRESS_LOCATION":
            message = tNew("invalidLocation")
            setError("wardCode", { type: "server", message })
            break
          case "NOTHING_TO_CHANGE":
            message = tChange("nothingToChange")
            break
          case "STORE_UNDER_REVIEW":
            message = tChange("underReview")
            break
          default:
            message = errorMessage(error, tChange("failed"))
        }
        setFormError(message)
        toast.error(message)
      },
    },
  })

  const cancel = useSellerStoresCancelInfoChange({
    mutation: {
      onSuccess: async (data) => {
        toast.success(tChange("cancelled"))
        await applyResult(data)
      },
      onError: (error) => {
        toast.error(errorMessage(error, tChange("cancelFailed")))
      },
    },
  })

  const disabled = underReview || locked || request.isPending

  const onSubmit = handleSubmit((values) => {
    setFormError("")
    const data = toStoreInfoChangeRequest(values, defaults)
    if (!data) {
      setFormError(tChange("nothingToChange"))
      return
    }
    request.mutate({ storeId, data })
  })

  const requestedRows = pending
    ? [
        { label: t("name"), value: pending.requested.name },
        { label: t("phone"), value: pending.requested.phone },
        {
          label: tChange("pickupAddress"),
          value:
            [
              pending.requested.address,
              pending.requested.ward,
              pending.requested.province,
            ]
              .filter(Boolean)
              .join(", ") || null,
        },
      ].filter((row) => row.value)
    : []

  return (
    <SellerCard title={tChange("title")} description={tChange("description")}>
      <form method="post" noValidate onSubmit={onSubmit} className="space-y-4">
        {pending && (
          <SellerNotice
            tone="amber"
            action={
              <button
                type="button"
                className={sellerButton.small}
                disabled={cancel.isPending}
                onClick={() => cancel.mutate({ storeId })}
              >
                {cancel.isPending
                  ? tChange("cancelling")
                  : tChange("cancelRequest")}
              </button>
            }
          >
            <span className="block font-semibold">
              {tChange("pendingTitle")}
            </span>
            {requestedRows.map((row) => (
              <span key={row.label} className="block">
                {row.label}: {row.value}
              </span>
            ))}
            <span className="block text-xs">
              {tChange("submittedAt", {
                time: format.dateTime(new Date(pending.submittedAt), {
                  dateStyle: "short",
                  timeStyle: "short",
                }),
              })}
            </span>
          </SellerNotice>
        )}
        {rejected && (
          <SellerNotice tone="red">
            <span className="block font-semibold">
              {tChange("rejectedTitle")}
            </span>
            <span className="block">
              {rejected.rejectionReason
                ? tChange("rejectedReason", {
                    reason: rejected.rejectionReason,
                  })
                : tChange("rejectedNoReason")}
            </span>
          </SellerNotice>
        )}
        {underReview && (
          <SellerNotice tone="amber">{tChange("underReview")}</SellerNotice>
        )}
        {locked && !underReview && (
          <SellerNotice tone="red">{tChange("locked")}</SellerNotice>
        )}

        <fieldset
          disabled={disabled}
          className="grid gap-4 disabled:opacity-70 sm:grid-cols-2"
        >
          <StoreFormField
            id={id("name")}
            label={t("name")}
            required
            error={errorText(errors.name?.message)}
          >
            <input
              id={id("name")}
              className={sellerField.input}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={`${id("name")}-error`}
              {...register("name")}
            />
          </StoreFormField>
          <StoreFormField
            id={id("phone")}
            label={t("phone")}
            required
            error={errorText(errors.phone?.message)}
          >
            <input
              id={id("phone")}
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              className={sellerField.input}
              placeholder={tNew("phonePlaceholder")}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={`${id("phone")}-error`}
              {...register("phone")}
            />
          </StoreFormField>
          <p className={`${sellerField.hint} sm:col-span-2`}>
            {t("pickupHint")}
          </p>
          <StoreLocationFields
            idPrefix={uid}
            provinceCode={provinceCode}
            wardCode={wardCode}
            provinceError={errorText(errors.provinceCode?.message)}
            wardError={errorText(errors.wardCode?.message)}
            disabled={disabled}
            onProvinceChange={(next) => {
              setValue("provinceCode", next, selectOptions)
              setValue("wardCode", "", selectOptions)
            }}
            onWardChange={(next) => setValue("wardCode", next, selectOptions)}
          />
          <StoreFormField
            id={id("detail")}
            label={t("address")}
            required
            className="sm:col-span-2"
            error={errorText(errors.detail?.message)}
          >
            <input
              id={id("detail")}
              autoComplete="street-address"
              className={sellerField.input}
              placeholder={tNew("detailPlaceholder")}
              aria-invalid={Boolean(errors.detail)}
              aria-describedby={`${id("detail")}-error`}
              {...register("detail")}
            />
          </StoreFormField>
        </fieldset>

        {formError && (
          <SellerNotice tone="red" role="alert">
            {formError}
          </SellerNotice>
        )}

        {!underReview && !locked && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={sellerField.hint}>
              {needsReview ? tChange("hintReview") : tChange("hintImmediate")}
            </p>
            <button
              type="submit"
              className={sellerButton.primary}
              disabled={disabled}
            >
              {request.isPending
                ? tChange("submitting")
                : needsReview
                  ? tChange("submit")
                  : tChange("save")}
            </button>
          </div>
        )}
      </form>
    </SellerCard>
  )
}
