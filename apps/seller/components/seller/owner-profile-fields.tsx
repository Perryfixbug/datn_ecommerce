"use client"

import { MediaUpload } from "@shared/ui/components/media-upload"
import { useTranslations } from "next-intl"
import { useId, type ReactNode } from "react"
import {
  Controller,
  useFormContext,
  useWatch,
  type FieldPath,
  type UseFormSetError,
} from "react-hook-form"

import { Link } from "@/i18n/navigation"

import {
  OWNER_TAX_TYPES,
  type OwnerFormValues,
  type SellerOwnerProfile,
} from "./seller-forms"
import { getSellerErrorInfo } from "./seller-helpers"
import { SellerNotice, sellerField } from "./seller-ui"
import { useSellerUpload } from "./use-seller-upload"

/** Form chứa phần hồ sơ chủ đặt dưới khóa `owner` (đăng ký cửa hàng, hồ sơ chủ). */
interface OwnerFormHost {
  owner: OwnerFormValues
}

const OWNER_PROFILE_PATH = "/account/owner-profile"

/** Đổi khóa lỗi form (`seller.errors.*`) thành câu hiển thị; lỗi backend giữ nguyên. */
export function useSellerFieldErrorText() {
  const t = useTranslations("seller.errors")
  return (message?: string) =>
    message
      ? t.has(message as "required")
        ? t(message as "required")
        : message
      : undefined
}

const OWNER_FIELDS = [
  "taxType",
  "companyName",
  "taxCode",
  "idNumber",
  "idFrontUrl",
  "idBackUrl",
] as const satisfies readonly (keyof OwnerFormValues)[]

/**
 * Gắn lỗi trả về từ backend cho phần hồ sơ chủ: lỗi field (VALIDATION_ERROR)
 * và trùng số CCCD/mã số thuế (409). Trả true khi đã gắn được ít nhất một lỗi.
 */
export function applyOwnerErrors<T extends OwnerFormHost>(
  error: unknown,
  setError: UseFormSetError<T>,
  messages: { idTaken: string; taxCodeTaken: string }
) {
  const { code, fieldErrors } = getSellerErrorInfo(error)
  const set = (field: keyof OwnerFormValues, message: string) =>
    setError(`owner.${field}` as FieldPath<T>, { type: "server", message })
  let applied = false
  for (const field of OWNER_FIELDS)
    if (fieldErrors[field]) {
      set(field, fieldErrors[field])
      applied = true
    }
  if (code === "OWNER_ID_TAKEN") {
    set("idNumber", messages.idTaken)
    applied = true
  }
  if (code === "TAX_CODE_TAKEN") {
    set("taxCode", messages.taxCodeTaken)
    applied = true
  }
  return applied
}

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string
  label: ReactNode
  required?: boolean
  hint?: ReactNode
  error?: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={sellerField.label}>
        {label} {required && <span className="text-[#b42318]">*</span>}
      </label>
      {children}
      {hint && <p className={sellerField.hint}>{hint}</p>}
      <p id={`${id}-error`} className={sellerField.error}>
        {error}
      </p>
    </div>
  )
}

/**
 * Phần "Thuế & CCCD" dùng chung cho form đăng ký cửa hàng và trang hồ sơ chủ.
 * Loại hình thuế quyết định trường bắt buộc: doanh nghiệp cần tên, mọi loại
 * trừ cá nhân cần mã số thuế. Phải đặt trong `FormProvider` có khóa `owner`.
 */
export function OwnerProfileFields({
  savedIdMasked,
}: {
  /** Số CCCD đã lưu (dạng che) để nhắc người bán nhập lại đầy đủ. */
  savedIdMasked?: string | null
}) {
  const t = useTranslations("seller.ownerProfile")
  const errorText = useSellerFieldErrorText()
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<OwnerFormHost>()
  const taxType = useWatch({ control, name: "owner.taxType" })
  const ownerErrors = errors.owner
  // Ảnh CCCD tải lên Cloudinary dạng authenticated (riêng tư); `name` đặt tên tệp theo mặt.
  const uploads = {
    idFrontUrl: useSellerUpload({ name: "mat-truoc" }),
    idBackUrl: useSellerUpload({ name: "mat-sau" }),
  }

  const idImage = (name: "idFrontUrl" | "idBackUrl") => (
    <Field
      id={id(name)}
      label={t(name)}
      required
      error={errorText(ownerErrors?.[name]?.message)}
    >
      <Controller
        control={control}
        name={`owner.${name}`}
        render={({ field }) => (
          <MediaUpload
            {...uploads[name]}
            id={id(name)}
            label={t(name)}
            hideLabel
            hint={t("imageHint")}
            purpose="identity"
            value={field.value || null}
            onChange={(next) => field.onChange(next ?? "")}
            aria-invalid={Boolean(ownerErrors?.[name])}
            aria-describedby={`${id(name)}-error`}
          />
        )}
      />
    </Field>
  )

  const input = (
    name: Exclude<keyof OwnerFormValues, "taxType">,
    extra?: { inputMode?: "numeric"; placeholder?: string }
  ) => (
    <input
      id={id(name)}
      className={sellerField.input}
      aria-invalid={Boolean(ownerErrors?.[name])}
      aria-describedby={`${id(name)}-error`}
      {...extra}
      {...register(`owner.${name}`)}
    />
  )

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className={sellerField.label}>
          {t("taxType")} <span className="text-[#b42318]">*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {OWNER_TAX_TYPES.map((type) => (
            <label
              key={type}
              className="inline-flex h-9 cursor-pointer items-center rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-4 text-sm font-medium text-[#252821] has-checked:border-[#65be9c] has-checked:bg-[#e8f3ee] has-checked:font-semibold has-checked:text-[#247456] has-focus-visible:ring-2 has-focus-visible:ring-[#247456]/20"
            >
              <input
                type="radio"
                value={type}
                className="sr-only"
                {...register("owner.taxType")}
              />
              {t(`taxTypes.${type}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {taxType !== "CaNhan" && (
          <Field
            id={id("companyName")}
            label={t("companyName")}
            required={taxType === "DoanhNghiep"}
            error={errorText(ownerErrors?.companyName?.message)}
          >
            {input("companyName", { placeholder: t("companyNamePlaceholder") })}
          </Field>
        )}
        <Field
          id={id("taxCode")}
          label={t("taxCode")}
          required={taxType !== "CaNhan"}
          hint={t("taxCodeHint")}
          error={errorText(ownerErrors?.taxCode?.message)}
        >
          {input("taxCode", { inputMode: "numeric" })}
        </Field>
        <Field
          id={id("idNumber")}
          label={t("idNumber")}
          required
          hint={
            savedIdMasked
              ? t("idNumberSaved", { masked: savedIdMasked })
              : t("idNumberHint")
          }
          error={errorText(ownerErrors?.idNumber?.message)}
        >
          {input("idNumber", { inputMode: "numeric" })}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {idImage("idFrontUrl")}
        {idImage("idBackUrl")}
      </div>
    </div>
  )
}

/** Tóm tắt hồ sơ chủ đã lưu (chỉ đọc); số CCCD luôn ở dạng che. */
export function OwnerProfileSummary({
  profile,
}: {
  profile: SellerOwnerProfile
}) {
  const t = useTranslations("seller.ownerProfile")
  const empty = <span className="text-[#8a847c]">{t("notSet")}</span>
  const image = (url: string | null) =>
    url ? (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="font-semibold text-[#247456] underline"
      >
        {t("viewImage")}
      </a>
    ) : (
      empty
    )
  const rows: { key: string; label: string; value: ReactNode }[] = [
    {
      key: "taxType",
      label: t("taxType"),
      value: profile.taxType ? t(`taxTypes.${profile.taxType}`) : empty,
    },
    ...(profile.companyName
      ? [
          {
            key: "companyName",
            label: t("companyName"),
            value: profile.companyName,
          },
        ]
      : []),
    { key: "taxCode", label: t("taxCode"), value: profile.taxCode ?? empty },
    {
      key: "idNumber",
      label: t("idNumber"),
      value: profile.idNumberMasked ?? empty,
    },
    {
      key: "idFront",
      label: t("idFrontUrl"),
      value: image(profile.idFrontUrl),
    },
    { key: "idBack", label: t("idBackUrl"), value: image(profile.idBackUrl) },
  ]
  return (
    <dl className="grid gap-3 rounded-lg bg-[#fbf8f3] p-4 text-sm sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.key}>
          <dt className="text-[#6b6863]">{row.label}</dt>
          <dd className="mt-1 font-semibold break-all text-[#252821]">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Gửi lại hồ sơ bị chặn vì thiếu hồ sơ chủ (400 OWNER_PROFILE_REQUIRED). */
export function OwnerProfileRequiredNotice() {
  const t = useTranslations("seller.ownerProfile")
  return (
    <SellerNotice tone="red" role="alert">
      {t.rich("requiredNotice", {
        link: (chunks) => (
          <Link
            href={OWNER_PROFILE_PATH}
            className="font-semibold text-[#b42318] underline"
          >
            {chunks}
          </Link>
        ),
      })}
    </SellerNotice>
  )
}

/** Liên kết nhỏ tới trang hồ sơ chủ cửa hàng. */
export function OwnerProfileLink({ className }: { className?: string }) {
  const t = useTranslations("seller.ownerProfile")
  return (
    <Link
      href={OWNER_PROFILE_PATH}
      className={
        className ?? "text-sm font-semibold text-[#247456] hover:underline"
      }
    >
      {t("link")}
    </Link>
  )
}
