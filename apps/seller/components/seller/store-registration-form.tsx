"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  getSellerOwnerProfileGetOwnerProfileQueryKey,
  getSellerStoresListQueryKey,
  useSellerOwnerProfileGetOwnerProfile,
  useSellerStoresCreate,
  useSellerStoresList,
} from "@shared/api-client/shop"
import { MediaUpload } from "@shared/ui/components/media-upload"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useId, useState } from "react"
import {
  Controller,
  FormProvider,
  useForm,
  useWatch,
  type FieldPath,
} from "react-hook-form"
import { toast } from "sonner"

import { Link, useRouter } from "@/i18n/navigation"

import {
  OwnerProfileFields,
  OwnerProfileSummary,
  applyOwnerErrors,
  useSellerFieldErrorText,
} from "./owner-profile-fields"
import {
  emptyStoreRegistrationForm,
  storeRegistrationFormSchema,
  toOwnerFormValues,
  toStoreRegistrationRequest,
  type StoreRegistrationFormValues,
} from "./seller-forms"
import {
  MAX_STORES_PER_SELLER,
  getSellerErrorInfo,
  storeLimitReached,
} from "./seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "./seller-query-state"
import {
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  SellerSkeleton,
  sellerButton,
  sellerField,
} from "./seller-ui"
import {
  StoreFormField as Field,
  StoreLocationFields,
} from "./store-location-fields"
import { useSellerUpload } from "./use-seller-upload"

const STORE_FIELDS = [
  "name",
  "description",
  "imageUrl",
  "phone",
  "provinceCode",
  "wardCode",
  "detail",
] as const satisfies readonly FieldPath<StoreRegistrationFormValues>[]

/**
 * S-003 (đặc tả 1.75): người bán đăng ký cửa hàng mới gồm thông tin cửa hàng,
 * địa chỉ lấy hàng và hồ sơ chủ (thuế, CCCD). Hồ sơ chủ lưu ở cấp người bán:
 * đã lưu đủ thì chỉ hiện tóm tắt, người bán có thể mở ra để cập nhật (trừ khi
 * đã khóa). Gửi xong cửa hàng ở trạng thái Chờ duyệt.
 */
export function StoreRegistrationForm() {
  const t = useTranslations("seller.storeNew")
  const tOwner = useTranslations("seller.ownerProfile")
  const errorText = useSellerFieldErrorText()
  const errorMessage = useSellerMutationErrorMessage()
  const queryClient = useQueryClient()
  const router = useRouter()
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`
  const [formError, setFormError] = useState("")
  // Cửa hàng chưa tồn tại: ảnh vào thư mục tạm, API chuyển vào thư mục cửa hàng khi tạo.
  const upload = useSellerUpload()

  const stores = useSellerStoresList()
  const profile = useSellerOwnerProfileGetOwnerProfile()
  const form = useForm<StoreRegistrationFormValues>({
    resolver: zodResolver(storeRegistrationFormSchema),
    defaultValues: emptyStoreRegistrationForm,
  })
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors, isSubmitted },
  } = form
  const [provinceCode, wardCode, withOwner] = useWatch({
    control,
    name: ["provinceCode", "wardCode", "withOwner"],
  })
  const selectOptions = { shouldDirty: true, shouldValidate: isSubmitted }

  const saved = profile.data
  // Chưa lưu hồ sơ chủ thì bắt buộc nhập kèm cửa hàng.
  useEffect(() => {
    if (saved && !saved.completed) setValue("withOwner", true)
  }, [saved, setValue])

  const limitReached = storeLimitReached(stores.data?.items.length ?? 0)

  const create = useSellerStoresCreate({
    mutation: {
      onSuccess: async (store) => {
        toast.success(t("submitted"))
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getSellerStoresListQueryKey(),
          }),
          queryClient.invalidateQueries({
            queryKey: getSellerOwnerProfileGetOwnerProfileQueryKey(),
          }),
        ])
        router.push({ pathname: "/store", query: { store: store.storeId } })
      },
      onError: (error) => {
        const info = getSellerErrorInfo(error)
        for (const field of STORE_FIELDS)
          if (info.fieldErrors[field])
            setError(field, {
              type: "server",
              message: info.fieldErrors[field],
            })
        applyOwnerErrors(error, setError, {
          idTaken: tOwner("idTaken"),
          taxCodeTaken: tOwner("taxCodeTaken"),
        })
        let message: string
        switch (info.code) {
          case "STORE_LIMIT_REACHED":
            message = t("limitReached", { max: MAX_STORES_PER_SELLER })
            break
          case "INVALID_ADDRESS_LOCATION":
            message = t("invalidLocation")
            setError("wardCode", { type: "server", message })
            break
          case "OWNER_PROFILE_REQUIRED":
            message = t("ownerRequired")
            setValue("withOwner", true)
            break
          case "OWNER_PROFILE_LOCKED":
            message = tOwner("lockedError")
            setValue("withOwner", false)
            break
          case "OWNER_ID_TAKEN":
            message = tOwner("idTaken")
            break
          case "TAX_CODE_TAKEN":
            message = tOwner("taxCodeTaken")
            break
          default:
            message = errorMessage(error, t("submitFailed"))
        }
        setFormError(message)
        toast.error(message)
      },
    },
  })

  /** Mở phần hồ sơ chủ đã lưu để sửa, điền sẵn các giá trị không nhạy cảm. */
  function editOwner() {
    setValue("owner", toOwnerFormValues(saved))
    setValue("withOwner", true)
  }

  function keepSavedOwner() {
    setValue("withOwner", false)
    form.clearErrors("owner")
  }

  const ownerReady = Boolean(saved)

  return (
    <section className="mx-auto w-full max-w-[880px] space-y-6">
      <Link
        href="/stores"
        className="text-sm font-semibold text-[#247456] hover:underline"
      >
        ‹ {t("back")}
      </Link>
      <SellerPageHeader title={t("title")} description={t("description")} />

      {limitReached && (
        <SellerNotice tone="amber" role="alert">
          {t("limitReached", { max: MAX_STORES_PER_SELLER })}
        </SellerNotice>
      )}

      <FormProvider {...form}>
        <form
          method="post"
          noValidate
          className="space-y-6"
          onSubmit={handleSubmit((values) => {
            setFormError("")
            create.mutate({ data: toStoreRegistrationRequest(values) })
          })}
        >
          <SellerCard title={t("storeSection")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id={id("name")}
                label={t("name")}
                required
                error={errorText(errors.name?.message)}
              >
                <input
                  id={id("name")}
                  className={sellerField.input}
                  placeholder={t("namePlaceholder")}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={`${id("name")}-error`}
                  {...register("name")}
                />
              </Field>
              <Field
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
                  placeholder={t("phonePlaceholder")}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={`${id("phone")}-error`}
                  {...register("phone")}
                />
              </Field>
              <Field
                id={id("description")}
                label={t("descriptionLabel")}
                className="sm:col-span-2"
                error={errorText(errors.description?.message)}
              >
                <textarea
                  id={id("description")}
                  className={sellerField.textarea}
                  placeholder={t("descriptionPlaceholder")}
                  aria-invalid={Boolean(errors.description)}
                  aria-describedby={`${id("description")}-error`}
                  {...register("description")}
                />
              </Field>
              <Field
                id={id("imageUrl")}
                label={t("imageUrl")}
                className="sm:col-span-2"
                error={errorText(errors.imageUrl?.message)}
              >
                <Controller
                  control={control}
                  name="imageUrl"
                  render={({ field }) => (
                    <MediaUpload
                      {...upload}
                      id={id("imageUrl")}
                      label={t("imageUrl")}
                      hideLabel
                      hint={t("imageHint")}
                      purpose="store-image"
                      value={field.value || null}
                      onChange={(next) => field.onChange(next ?? "")}
                      disabled={create.isPending}
                      aria-invalid={Boolean(errors.imageUrl)}
                      aria-describedby={`${id("imageUrl")}-error`}
                    />
                  )}
                />
              </Field>
            </div>
          </SellerCard>

          <SellerCard
            title={t("addressSection")}
            description={t("addressHint")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <StoreLocationFields
                idPrefix={uid}
                provinceCode={provinceCode}
                wardCode={wardCode}
                provinceError={errorText(errors.provinceCode?.message)}
                wardError={errorText(errors.wardCode?.message)}
                onProvinceChange={(next) => {
                  setValue("provinceCode", next, selectOptions)
                  setValue("wardCode", "", selectOptions)
                }}
                onWardChange={(next) =>
                  setValue("wardCode", next, selectOptions)
                }
              />
              <Field
                id={id("detail")}
                label={t("detail")}
                required
                className="sm:col-span-2"
                error={errorText(errors.detail?.message)}
              >
                <input
                  id={id("detail")}
                  autoComplete="street-address"
                  className={sellerField.input}
                  placeholder={t("detailPlaceholder")}
                  aria-invalid={Boolean(errors.detail)}
                  aria-describedby={`${id("detail")}-error`}
                  {...register("detail")}
                />
              </Field>
            </div>
          </SellerCard>

          <SellerCard
            title={t("ownerSection")}
            description={t("ownerHint")}
            action={
              saved?.completed &&
              !saved.locked &&
              (withOwner ? (
                <button
                  type="button"
                  className={sellerButton.small}
                  onClick={keepSavedOwner}
                >
                  {tOwner("useSaved")}
                </button>
              ) : (
                <button
                  type="button"
                  className={sellerButton.small}
                  onClick={editOwner}
                >
                  {tOwner("update")}
                </button>
              ))
            }
          >
            {profile.isPending && <SellerSkeleton className="h-40" />}
            {profile.isError && (
              <SellerQueryError
                error={profile.error}
                onRetry={() => profile.refetch()}
              />
            )}
            {saved && !withOwner && (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-[#247456]">
                  {tOwner("summaryTitle")}
                </p>
                <OwnerProfileSummary profile={saved} />
                {saved.locked && (
                  <p className={sellerField.hint}>{tOwner("locked")}</p>
                )}
              </div>
            )}
            {saved && withOwner && (
              <OwnerProfileFields savedIdMasked={saved.idNumberMasked} />
            )}
          </SellerCard>

          {formError && (
            <SellerNotice tone="red" role="alert">
              {formError}
            </SellerNotice>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={sellerField.hint}>{t("reviewNote")}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/stores" className={sellerButton.outline}>
                {t("cancel")}
              </Link>
              <button
                type="submit"
                className={sellerButton.primary}
                disabled={create.isPending || !ownerReady || limitReached}
              >
                {create.isPending ? t("submitting") : t("submit")}
              </button>
            </div>
          </div>
        </form>
      </FormProvider>
    </section>
  )
}
