"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  getSellerProfileGetProfileQueryKey,
  useSellerOwnerProfileGetOwnerProfile,
  useSellerProfileChangePassword,
  useSellerProfileGetProfile,
  useSellerProfileUpdateProfile,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState, useTransition } from "react"
import { useForm, type FieldPath, type UseFormSetError } from "react-hook-form"
import { toast } from "sonner"

import { Link, useRouter } from "@/i18n/navigation"

import { OwnerProfileLink } from "./owner-profile-fields"
import {
  BIRTH_DATE_MIN,
  GENDERS,
  latestBirthDate,
  passwordFormSchema,
  profileFormSchema,
  toPasswordChangeRequest,
  toProfileUpdateRequest,
  type PasswordFormValues,
  type ProfileFormValues,
} from "./seller-forms"
import { getSellerErrorInfo } from "./seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "./seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "./seller-ui"

function useErrorText() {
  const t = useTranslations("seller.errors")
  return (message?: string) =>
    message
      ? t.has(message as "required")
        ? t(message as "required")
        : message
      : undefined
}

/** Gắn lỗi field từ backend vào form (chỉ các field form đang có). */
function applyFieldErrors<T extends Record<string, unknown>>(
  error: unknown,
  fields: readonly FieldPath<T>[],
  setError: UseFormSetError<T>
) {
  const { fieldErrors } = getSellerErrorInfo(error)
  for (const field of fields)
    if (fieldErrors[field])
      setError(field, { type: "server", message: fieldErrors[field] })
}

export function SellerAccount() {
  const t = useTranslations("seller.account")
  const router = useRouter()
  const queryClient = useQueryClient()
  const [loggingOut, startLogout] = useTransition()

  function logout() {
    startLogout(async () => {
      const response = await fetch("/api/seller-session", { method: "DELETE" })
      if (!response.ok) {
        toast.error(t("logoutFailed"))
        return
      }
      router.replace("/login")
      router.refresh()
      // Bỏ dữ liệu của phiên vừa đăng xuất để tài khoản sau không thấy lại.
      queryClient.clear()
    })
  }

  return (
    <section className="space-y-6">
      <SellerPageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <button
            type="button"
            className={sellerButton.danger}
            onClick={logout}
            disabled={loggingOut}
          >
            {loggingOut ? t("loggingOut") : t("logout")}
          </button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <ProfileCard />
          <PasswordCard />
        </div>
        <AccountStatus />
      </div>
    </section>
  )
}

function ProfileCard() {
  const t = useTranslations("seller")
  const errorText = useErrorText()
  const errorMessage = useSellerMutationErrorMessage()
  const queryClient = useQueryClient()
  const profile = useSellerProfileGetProfile()
  const { register, handleSubmit, formState, reset, setError } =
    useForm<ProfileFormValues>({
      resolver: zodResolver(profileFormSchema),
      defaultValues: { name: "", birthDate: "", gender: "" },
    })

  useEffect(() => {
    if (profile.data)
      reset({
        name: profile.data.name,
        birthDate: profile.data.birthDate ?? "",
        gender: profile.data.gender ?? "",
      })
  }, [profile.data, reset])

  const update = useSellerProfileUpdateProfile({
    mutation: {
      onSuccess: (data) => {
        queryClient.setQueryData(getSellerProfileGetProfileQueryKey(), data)
        toast.success(t("account.saved"))
      },
      onError: (error) => {
        applyFieldErrors<ProfileFormValues>(
          error,
          ["name", "birthDate", "gender"],
          setError
        )
        toast.error(errorMessage(error, t("account.saveFailed")))
      },
    },
  })

  const formId = "seller-profile-form"

  return (
    <SellerCard
      title={t("account.info")}
      action={
        profile.data && (
          <button
            type="submit"
            form={formId}
            className={sellerButton.primary}
            disabled={update.isPending || !formState.isDirty}
          >
            {update.isPending ? t("common.saving") : t("common.save")}
          </button>
        )
      }
    >
      {profile.isPending && <SellerSkeleton className="h-40" />}
      {profile.isError && (
        <SellerQueryError
          error={profile.error}
          onRetry={() => profile.refetch()}
        />
      )}
      {profile.data && (
        <form
          method="post"
          id={formId}
          noValidate
          onSubmit={handleSubmit((values) =>
            update.mutate({ data: toProfileUpdateRequest(values) })
          )}
          className="grid gap-4"
        >
          <div className="flex items-center gap-4">
            <span className="grid size-16 place-items-center rounded-full bg-[#c9a27c] text-xl font-bold text-white">
              {profile.data.name.trim().slice(0, 1).toUpperCase()}
            </span>
            <p className={sellerField.hint}>{t("account.avatarHint")}</p>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="seller-name" className={sellerField.label}>
              {t("account.name")} <span className="text-[#b42318]">*</span>
            </label>
            <input
              id="seller-name"
              autoComplete="name"
              className={sellerField.input}
              aria-invalid={Boolean(formState.errors.name)}
              aria-describedby="seller-name-error"
              {...register("name")}
            />
            <p id="seller-name-error" className={sellerField.error}>
              {errorText(formState.errors.name?.message)}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="seller-birth-date" className={sellerField.label}>
                {t("account.birthDate")}
              </label>
              <input
                id="seller-birth-date"
                type="date"
                autoComplete="bday"
                min={BIRTH_DATE_MIN}
                max={latestBirthDate()}
                className={sellerField.input}
                aria-invalid={Boolean(formState.errors.birthDate)}
                aria-describedby="seller-birth-date-error"
                {...register("birthDate")}
              />
              <p id="seller-birth-date-error" className={sellerField.error}>
                {errorText(formState.errors.birthDate?.message)}
              </p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="seller-gender" className={sellerField.label}>
                {t("account.gender")}
              </label>
              <select
                id="seller-gender"
                autoComplete="sex"
                className={sellerField.input}
                {...register("gender")}
              >
                <option value="">{t("account.genderUnset")}</option>
                {GENDERS.map((gender) => (
                  <option key={gender} value={gender}>
                    {t(`account.genders.${gender}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="seller-email" className={sellerField.label}>
                {t("account.email")}
              </label>
              <input
                id="seller-email"
                value={profile.data.email}
                readOnly
                disabled
                className={sellerField.input}
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="seller-phone" className={sellerField.label}>
                {t("account.phone")}
              </label>
              <input
                id="seller-phone"
                value={profile.data.phone}
                readOnly
                disabled
                className={sellerField.input}
              />
            </div>
          </div>
          <p className={sellerField.hint}>{t("account.contactHint")}</p>
        </form>
      )}
    </SellerCard>
  )
}

const PASSWORD_FIELDS = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
] as const

function PasswordCard() {
  const t = useTranslations("seller")
  const errorText = useErrorText()
  const errorMessage = useSellerMutationErrorMessage()
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const { register, handleSubmit, formState, reset, setError } =
    useForm<PasswordFormValues>({
      resolver: zodResolver(passwordFormSchema),
      defaultValues: {
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      },
    })
  const change = useSellerProfileChangePassword({
    mutation: {
      onSuccess: () => {
        reset()
        toast.success(t("account.passwordChanged"))
      },
      onError: (error) => {
        applyFieldErrors<PasswordFormValues>(error, PASSWORD_FIELDS, setError)
        toast.error(errorMessage(error, t("account.passwordFailed")))
      },
    },
  })

  return (
    <SellerCard
      title={t("account.password")}
      description={t("account.passwordHint")}
    >
      <form
        method="post"
        noValidate
        onSubmit={handleSubmit((values) =>
          change.mutate({ data: toPasswordChangeRequest(values) })
        )}
        className="grid gap-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {PASSWORD_FIELDS.map((field) => (
            <div
              key={field}
              className={
                field === "currentPassword"
                  ? "grid gap-1.5 sm:col-span-2"
                  : "grid gap-1.5"
              }
            >
              <label htmlFor={`seller-${field}`} className={sellerField.label}>
                {t(`account.fields.${field}`)}{" "}
                <span className="text-[#b42318]">*</span>
              </label>
              <div className="relative">
                <input
                  id={`seller-${field}`}
                  type={visible[field] ? "text" : "password"}
                  autoComplete={
                    field === "currentPassword"
                      ? "current-password"
                      : "new-password"
                  }
                  placeholder={t(`account.placeholders.${field}`)}
                  className={`${sellerField.input} pr-14`}
                  aria-invalid={Boolean(formState.errors[field])}
                  aria-describedby={`seller-${field}-error`}
                  {...register(field)}
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-[#6b6863]"
                  aria-pressed={Boolean(visible[field])}
                  onClick={() =>
                    setVisible((state) => ({
                      ...state,
                      [field]: !state[field],
                    }))
                  }
                >
                  {visible[field] ? t("account.hide") : t("account.show")}
                </button>
              </div>
              <p id={`seller-${field}-error`} className={sellerField.error}>
                {errorText(formState.errors[field]?.message)}
              </p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Đang đăng nhập nên dùng trang đặt lại trong khu Tài khoản;
              /forgot-password chỉ dành cho người chưa đăng nhập. */}
          <Link
            href="/account/password-reset"
            className="text-sm font-semibold text-[#247456]"
          >
            {t("account.forgot")}
          </Link>
          <button
            type="submit"
            className={sellerButton.primary}
            disabled={change.isPending}
          >
            {change.isPending
              ? t("account.updatingPassword")
              : t("account.updatePassword")}
          </button>
        </div>
      </form>
    </SellerCard>
  )
}

function AccountStatus() {
  const t = useTranslations("seller")
  const profile = useSellerProfileGetProfile()
  return (
    <aside className="space-y-6">
      <SellerCard title={t("account.statusTitle")}>
        <dl className="space-y-2.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-[#6b6863]">{t("account.role")}</dt>
            <dd className="font-semibold">{t("account.roleValue")}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[#6b6863]">{t("account.accountId")}</dt>
            <dd className="font-semibold">{profile.data?.id ?? "—"}</dd>
          </div>
        </dl>
      </SellerCard>
      <OwnerProfileCard />
      <SellerCard title={t("account.sessions")}>
        <p className="text-sm text-[#6b6863]">{t("account.sessionsPending")}</p>
      </SellerCard>
      <SellerCard title={t("account.notifications")}>
        <p className="text-sm text-[#6b6863]">
          {t("account.notificationsPending")}
        </p>
      </SellerCard>
    </aside>
  )
}

/** Trạng thái hồ sơ chủ cửa hàng (thuế, CCCD) kèm liên kết sang trang hồ sơ. */
function OwnerProfileCard() {
  const t = useTranslations("seller.ownerProfile")
  const owner = useSellerOwnerProfileGetOwnerProfile()
  const status = owner.data
    ? owner.data.locked
      ? "locked"
      : owner.data.completed
        ? "completed"
        : "incomplete"
    : undefined
  return (
    <SellerCard
      title={t("title")}
      action={
        status && (
          <SellerBadge
            tone={
              status === "incomplete"
                ? "amber"
                : status === "locked"
                  ? "neutral"
                  : "green"
            }
          >
            {t(`status.${status}`)}
          </SellerBadge>
        )
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-[#6b6863]">{t("accountHint")}</p>
        <OwnerProfileLink />
      </div>
    </SellerCard>
  )
}
