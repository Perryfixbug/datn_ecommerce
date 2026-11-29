"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import {
  useBuyerLocationsListProvinces,
  useBuyerLocationsListWards,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"

import {
  addressFormSchema,
  addressTypes,
  emptyAddressForm,
  type AddressFormValues,
} from "@/lib/validation/account"
import {
  FormField,
  FormMessage,
  TextInput,
  accountInputClass,
  applyApiFieldErrors,
  outlineButtonClass,
  primaryButtonClass,
  useApiErrorText,
  useFieldErrorText,
} from "./form-controls"

const locationQuery = { retry: false, staleTime: Infinity } as const
const addressFields = [
  "recipientName",
  "phone",
  "provinceCode",
  "wardCode",
  "detail",
  "type",
] as const

export interface AddressFormProps {
  /** Giá trị ban đầu (sửa địa chỉ); mặc định là form trống. */
  defaultValues?: AddressFormValues
  /** Lưu địa chỉ; ném lỗi để form hiển thị lỗi trường/lỗi chung. */
  onSubmit: (values: AddressFormValues) => Promise<void>
  onCancel?: () => void
  pending?: boolean
  submitLabel?: string
  /** Ẩn ô "Đặt làm địa chỉ mặc định" khi màn hình không cần. */
  showDefaultToggle?: boolean
  /** Thông báo khi lưu thất bại mà backend không trả lý do cụ thể. */
  errorFallback?: string
  className?: string
}

/**
 * Form địa chỉ giao hàng dùng chung (sổ địa chỉ, thanh toán). Tỉnh/thành và
 * phường/xã lấy từ GET /api/v1/locations/provinces và .../{provinceCode}/wards.
 */
export function AddressForm({
  defaultValues = emptyAddressForm,
  onSubmit,
  onCancel,
  pending = false,
  submitLabel,
  showDefaultToggle = true,
  errorFallback,
  className,
}: AddressFormProps) {
  const t = useTranslations("account.addressForm")
  const tCommon = useTranslations("account.common")
  const fieldError = useFieldErrorText()
  const apiError = useApiErrorText()
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`
  const [message, setMessage] = useState("")
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitted },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressFormSchema),
    defaultValues,
  })
  const provinceCode = watch("provinceCode")
  const wardCode = watch("wardCode")
  const provinces = useBuyerLocationsListProvinces({ query: locationQuery })
  const wards = useBuyerLocationsListWards(provinceCode, {
    query: { ...locationQuery, enabled: provinceCode !== "" },
  })
  // Select điều khiển bằng state của form để giữ giá trị ban đầu khi danh sách
  // tỉnh/phường tải xong sau lần render đầu.
  const selectOptions = { shouldDirty: true, shouldValidate: isSubmitted }

  async function submit(values: AddressFormValues) {
    setMessage("")
    try {
      await onSubmit(values)
    } catch (error) {
      applyApiFieldErrors(error, setError, addressFields)
      const text = apiError(error, errorFallback)
      setMessage(text)
      toast.error(text)
    }
  }

  const locationsFailed = provinces.isError || wards.isError

  return (
    <form
      noValidate
      onSubmit={handleSubmit(submit)}
      className={cn("grid gap-4", className)}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={id("name")}
          label={t("recipientName")}
          error={fieldError(errors.recipientName?.message)}
        >
          <TextInput
            id={id("name")}
            autoComplete="name"
            placeholder={t("recipientNamePlaceholder")}
            invalid={Boolean(errors.recipientName)}
            {...register("recipientName")}
          />
        </FormField>
        <FormField
          id={id("phone")}
          label={t("phone")}
          error={fieldError(errors.phone?.message)}
        >
          <TextInput
            id={id("phone")}
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            placeholder={t("phonePlaceholder")}
            invalid={Boolean(errors.phone)}
            {...register("phone")}
          />
        </FormField>
        <FormField
          id={id("province")}
          label={t("province")}
          error={fieldError(errors.provinceCode?.message)}
        >
          <select
            id={id("province")}
            aria-invalid={Boolean(errors.provinceCode) || undefined}
            disabled={provinces.isPending || provinces.isError}
            className={accountInputClass}
            name="provinceCode"
            value={provinceCode}
            onChange={(event) => {
              setValue("provinceCode", event.target.value, selectOptions)
              setValue("wardCode", "", selectOptions)
            }}
          >
            <option value="">
              {provinces.isPending
                ? tCommon("loading")
                : t("provincePlaceholder")}
            </option>
            {provinces.data?.items.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          id={id("ward")}
          label={t("ward")}
          error={fieldError(errors.wardCode?.message)}
        >
          <select
            id={id("ward")}
            aria-invalid={Boolean(errors.wardCode) || undefined}
            disabled={provinceCode === "" || wards.isPending || wards.isError}
            className={accountInputClass}
            name="wardCode"
            value={wardCode}
            onChange={(event) =>
              setValue("wardCode", event.target.value, selectOptions)
            }
          >
            <option value="">
              {provinceCode === ""
                ? t("wardNeedsProvince")
                : wards.isPending
                  ? tCommon("loading")
                  : t("wardPlaceholder")}
            </option>
            {wards.data?.items.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      {locationsFailed && (
        <p role="alert" className="text-xs text-[#b42318]">
          {t("locationsFailed")}{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              if (provinces.isError) void provinces.refetch()
              if (wards.isError) void wards.refetch()
            }}
          >
            {tCommon("retry")}
          </button>
        </p>
      )}
      <FormField
        id={id("detail")}
        label={t("detail")}
        error={fieldError(errors.detail?.message)}
      >
        <TextInput
          id={id("detail")}
          autoComplete="street-address"
          placeholder={t("detailPlaceholder")}
          invalid={Boolean(errors.detail)}
          {...register("detail")}
        />
      </FormField>
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="float-left mr-2 text-sm font-semibold text-[#247456]">
          {t("type")}
        </legend>
        {addressTypes.map((type) => (
          <label
            key={type}
            className="inline-flex h-8 cursor-pointer items-center rounded-md border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-xs font-semibold text-[#247456] has-checked:border-[#247456] has-checked:bg-[#e3eee6] has-focus-visible:ring-2 has-focus-visible:ring-[#65be9c]/50"
          >
            <input
              type="radio"
              value={type}
              className="sr-only"
              {...register("type")}
            />
            {t(`types.${type}`)}
          </label>
        ))}
      </fieldset>
      {showDefaultToggle && (
        <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-[#247456]">
          <input
            type="checkbox"
            className="size-3.5 accent-[#247456]"
            {...register("makeDefault")}
          />
          {t("makeDefault")}
        </label>
      )}
      <FormMessage>{message}</FormMessage>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className={outlineButtonClass}
          >
            {tCommon("cancel")}
          </button>
        )}
        <button
          type="submit"
          disabled={pending}
          className={`${primaryButtonClass} h-9`}
        >
          {pending ? t("saving") : (submitLabel ?? t("save"))}
        </button>
      </div>
    </form>
  )
}
