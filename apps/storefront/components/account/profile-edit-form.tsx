"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import { Pencil } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import {
  getBuyerProfileGetProfileQueryKey,
  useBuyerProfileUpdateProfile,
  type BuyerProfileGetProfileQueryResult,
} from "@shared/api-client/shop"

import { useRouter } from "@/i18n/navigation"
import {
  BIRTH_DATE_MIN,
  GENDERS,
  profileFormSchema,
  toProfileRequest,
  vietnamToday,
  type ProfileFormValues,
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
import { AccountLoadError, AccountSkeleton } from "./query-state"
import { useAccountProfile } from "./use-account"

// "Chỉnh sửa hồ sơ" (PATCH /api/v1/me): sửa họ tên, ngày sinh và giới tính;
// email và số điện thoại hiển thị chỉ đọc. Để trống ngày sinh/giới tính là xóa.
export function ProfileEditSection() {
  const t = useTranslations("account")
  const profile = useAccountProfile()

  return (
    <section className="mt-6">
      <h1 className="text-[32px] font-bold tracking-tight text-[#252821]">
        {t("edit.title")}
      </h1>
      <div className="mt-4 max-w-[720px]">
        {profile.isPending ? (
          <AccountSkeleton rows={2} />
        ) : profile.isError ? (
          <AccountLoadError
            title={t("profile.loadFailed")}
            error={profile.error}
            onRetry={() => void profile.refetch()}
          />
        ) : (
          <ProfileEditForm profile={profile.data} />
        )}
      </div>
    </section>
  )
}

function ProfileEditForm({
  profile,
}: {
  profile: BuyerProfileGetProfileQueryResult
}) {
  const t = useTranslations("account.edit")
  const tCommon = useTranslations("account.common")
  const fieldError = useFieldErrorText()
  const apiError = useApiErrorText()
  const router = useRouter()
  const client = useQueryClient()
  const [message, setMessage] = useState("")
  const update = useBuyerProfileUpdateProfile()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: profile.name,
      birthDate: profile.birthDate ?? "",
      gender: profile.gender ?? "",
    },
  })

  async function submit(values: ProfileFormValues) {
    setMessage("")
    try {
      const saved = await update.mutateAsync({ data: toProfileRequest(values) })
      client.setQueryData(getBuyerProfileGetProfileQueryKey(), saved)
      toast.success(t("success"))
      router.push("/account/profile")
    } catch (error) {
      applyApiFieldErrors(error, setError, ["name", "birthDate", "gender"])
      const text = apiError(error, t("failed"))
      setMessage(text)
      toast.error(text)
    }
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit(submit)}
      className="grid gap-4"
    >
      <FormField
        id="profile-name"
        label={t("name")}
        error={fieldError(errors.name?.message)}
      >
        <div className="relative">
          <TextInput
            id="profile-name"
            autoComplete="name"
            placeholder={t("namePlaceholder")}
            invalid={Boolean(errors.name)}
            className="pr-10"
            {...register("name")}
          />
          <Pencil
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-[#247456]"
          />
        </div>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="profile-birth-date"
          label={t("birthDate")}
          error={fieldError(errors.birthDate?.message)}
        >
          <TextInput
            id="profile-birth-date"
            type="date"
            autoComplete="bday"
            min={BIRTH_DATE_MIN}
            max={previousDay(vietnamToday())}
            invalid={Boolean(errors.birthDate)}
            {...register("birthDate")}
          />
        </FormField>
        <FormField id="profile-gender" label={t("gender")}>
          <select
            id="profile-gender"
            autoComplete="sex"
            className={accountInputClass}
            {...register("gender")}
          >
            <option value="">{t("genderUnset")}</option>
            {GENDERS.map((gender) => (
              <option key={gender} value={gender}>
                {t(`genders.${gender}`)}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="profile-email" label={t("email")}>
          <TextInput
            id="profile-email"
            value={profile.email}
            readOnly
            className="bg-[#f3efe9] text-[#6b6863]"
          />
        </FormField>
        <FormField id="profile-phone" label={t("phone")}>
          <TextInput
            id="profile-phone"
            value={profile.phone}
            readOnly
            className="bg-[#f3efe9] text-[#6b6863]"
          />
        </FormField>
      </div>
      <p className="text-xs text-[#6b6863]">{t("readOnlyHint")}</p>
      <FormMessage>{message}</FormMessage>
      <div className="flex justify-end gap-2 border-t border-[#ddd5cb] pt-4">
        <button
          type="button"
          onClick={() => router.push("/account/profile")}
          className={outlineButtonClass}
        >
          {tCommon("cancel")}
        </button>
        <button
          type="submit"
          disabled={update.isPending || !isDirty}
          className={`${primaryButtonClass} h-9`}
        >
          {update.isPending ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  )
}

/** Ngày liền trước (YYYY-MM-DD), dùng làm giới hạn max của ô ngày sinh. */
function previousDay(date: string) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() - 1)
  return value.toISOString().slice(0, 10)
}
