"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  getSellerOwnerProfileGetOwnerProfileQueryKey,
  useSellerOwnerProfileGetOwnerProfile,
  useSellerOwnerProfileUpdateOwnerProfile,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import {
  OwnerProfileFields,
  OwnerProfileSummary,
  applyOwnerErrors,
} from "./owner-profile-fields"
import {
  emptyOwnerForm,
  ownerProfileFormSchema,
  toOwnerFormValues,
  toOwnerProfileRequest,
  type OwnerProfileFormValues,
  type SellerOwnerProfile,
} from "./seller-forms"
import { getSellerErrorInfo } from "./seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "./seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
} from "./seller-ui"

/**
 * Hồ sơ chủ cửa hàng (thuế, CCCD hai mặt) dùng chung mọi cửa hàng của người
 * bán. Người bán sửa tại đây khi hồ sơ cửa hàng bị từ chối rồi gửi lại ở "Cửa
 * hàng của tôi". Hồ sơ khóa (đã có cửa hàng được xác minh) chỉ hiển thị.
 */
export function SellerOwnerProfile() {
  const t = useTranslations("seller.ownerProfile")
  const profile = useSellerOwnerProfileGetOwnerProfile()

  return (
    <section className="mx-auto w-full max-w-[880px] space-y-6">
      <Link
        href="/account"
        className="text-sm font-semibold text-[#247456] hover:underline"
      >
        ‹ {t("back")}
      </Link>
      <SellerPageHeader title={t("title")} description={t("description")} />
      {profile.isPending && <SellerSkeleton className="h-72" />}
      {profile.isError && (
        <SellerQueryError
          error={profile.error}
          onRetry={() => profile.refetch()}
        />
      )}
      {profile.data &&
        (profile.data.locked ? (
          <SellerCard
            title={t("savedTitle")}
            action={<SellerBadge tone="green">{t("lockedBadge")}</SellerBadge>}
          >
            <div className="space-y-3">
              <SellerNotice>{t("locked")}</SellerNotice>
              <OwnerProfileSummary profile={profile.data} />
            </div>
          </SellerCard>
        ) : (
          <OwnerProfileForm profile={profile.data} />
        ))}
    </section>
  )
}

function OwnerProfileForm({ profile }: { profile: SellerOwnerProfile }) {
  const t = useTranslations("seller.ownerProfile")
  const queryClient = useQueryClient()
  const errorMessage = useSellerMutationErrorMessage()
  const [formError, setFormError] = useState("")
  const form = useForm<OwnerProfileFormValues>({
    resolver: zodResolver(ownerProfileFormSchema),
    defaultValues: { owner: { ...emptyOwnerForm } },
  })
  const { handleSubmit, reset, setError } = form

  useEffect(() => {
    reset({ owner: toOwnerFormValues(profile) })
  }, [profile, reset])

  const update = useSellerOwnerProfileUpdateOwnerProfile({
    mutation: {
      onSuccess: (data) => {
        queryClient.setQueryData(
          getSellerOwnerProfileGetOwnerProfileQueryKey(),
          data
        )
        toast.success(t("saved"))
      },
      onError: (error) => {
        applyOwnerErrors(error, setError, {
          idTaken: t("idTaken"),
          taxCodeTaken: t("taxCodeTaken"),
        })
        const { code } = getSellerErrorInfo(error)
        const message =
          code === "OWNER_PROFILE_LOCKED"
            ? t("lockedError")
            : code === "OWNER_ID_TAKEN"
              ? t("idTaken")
              : code === "TAX_CODE_TAKEN"
                ? t("taxCodeTaken")
                : errorMessage(error, t("saveFailed"))
        setFormError(message)
        toast.error(message)
        if (code === "OWNER_PROFILE_LOCKED")
          void queryClient.invalidateQueries({
            queryKey: getSellerOwnerProfileGetOwnerProfileQueryKey(),
          })
      },
    },
  })

  return (
    <FormProvider {...form}>
      <form
        method="post"
        noValidate
        className="space-y-6"
        onSubmit={handleSubmit((values) => {
          setFormError("")
          update.mutate({ data: toOwnerProfileRequest(values.owner) })
        })}
      >
        {profile.completed && (
          <SellerCard title={t("savedTitle")}>
            <OwnerProfileSummary profile={profile} />
          </SellerCard>
        )}
        <SellerCard
          title={profile.completed ? t("update") : t("formTitle")}
          description={t("formHint")}
        >
          <OwnerProfileFields savedIdMasked={profile.idNumberMasked} />
        </SellerCard>
        {formError && (
          <SellerNotice tone="red" role="alert">
            {formError}
          </SellerNotice>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#6b6863]">
            {t.rich("afterSave", {
              link: (chunks) => (
                <Link
                  href="/stores"
                  className="font-semibold text-[#247456] underline"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <button
            type="submit"
            className={sellerButton.primary}
            disabled={update.isPending}
          >
            {update.isPending ? t("saving") : t("save")}
          </button>
        </div>
      </form>
    </FormProvider>
  )
}
