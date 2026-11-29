"use client"

import {
  buyerProfileCreateAddress,
  buyerProfileSetDefaultAddress,
  getBuyerProfileListAddressesQueryKey,
  useBuyerLocationsListProvinces,
  useBuyerLocationsListWards,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"

import { outlineButton, pillButton } from "./commerce-ui"

// Hộp thoại thêm địa chỉ giao hàng ngay trong bước đặt hàng (Figma
// "Thêm địa chỉ giao hàng"), dùng hợp đồng sinh từ TypeSpec.

const field =
  "h-10 w-full rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-sm text-[#252821] placeholder:text-[#9a948c] disabled:opacity-60"
const TYPES = ["NhaRieng", "VanPhong"] as const
type AddressType = (typeof TYPES)[number]

export function AddAddressDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (addressId: string) => void
}) {
  const t = useTranslations("commerce")
  const client = useQueryClient()
  const [province, setProvince] = useState("")
  const [type, setType] = useState<AddressType>("NhaRieng")
  const [invalid, setInvalid] = useState(false)
  const provinces = useBuyerLocationsListProvinces({
    query: { enabled: open, retry: false, staleTime: Infinity },
  })
  const wards = useBuyerLocationsListWards(province, {
    query: { enabled: open && Boolean(province), retry: false },
  })
  const save = useMutation({
    mutationFn: async ({
      data,
      makeDefault,
    }: {
      data: Parameters<typeof buyerProfileCreateAddress>[0]
      makeDefault: boolean
    }) => {
      const created = await buyerProfileCreateAddress(data)
      if (makeDefault) await buyerProfileSetDefaultAddress(created.addressId)
      return created
    },
    onSuccess: async (created) => {
      await client.invalidateQueries({
        queryKey: getBuyerProfileListAddressesQueryKey(),
      })
      setProvince("")
      setType("NhaRieng")
      onCreated(created.addressId)
      onOpenChange(false)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? "").trim()
    const parsed = shop.BuyerProfileCreateAddressBody.safeParse({
      recipientName: text("recipientName"),
      phone: text("phone"),
      provinceCode: text("provinceCode"),
      wardCode: text("wardCode"),
      detail: text("detail"),
      type,
    })
    setInvalid(!parsed.success)
    if (parsed.success)
      save.mutate({
        data: parsed.data,
        makeDefault: form.get("isDefault") === "on",
      })
  }

  const locationsFailed = provinces.isError || wards.isError
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!save.isPending) {
          save.reset()
          setInvalid(false)
          onOpenChange(next)
        }
      }}
    >
      <DialogContent className="max-w-[calc(100%-2rem)] gap-4 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[640px]">
        <DialogTitle className="text-xl font-semibold">
          {t("addressForm.title")}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {t("addressForm.description")}
        </DialogDescription>
        <form className="grid gap-4 text-sm" onSubmit={submit} noValidate>
          <fieldset
            disabled={save.isPending}
            className="grid gap-4 sm:grid-cols-2"
          >
            <label className="grid gap-1.5 font-medium">
              {t("addressForm.recipient")}
              <input
                name="recipientName"
                maxLength={100}
                autoComplete="name"
                placeholder={t("addressForm.recipientPlaceholder")}
                className={field}
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              {t("addressForm.phone")}
              <input
                name="phone"
                inputMode="tel"
                autoComplete="tel"
                maxLength={10}
                placeholder={t("addressForm.phonePlaceholder")}
                className={field}
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              {t("addressForm.province")}
              <select
                name="provinceCode"
                value={province}
                onChange={(event) => setProvince(event.target.value)}
                className={field}
              >
                <option value="">{t("addressForm.provincePlaceholder")}</option>
                {provinces.data?.items.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 font-medium">
              {t("addressForm.ward")}
              <select
                key={province}
                name="wardCode"
                defaultValue=""
                disabled={!province}
                className={field}
              >
                <option value="">{t("addressForm.wardPlaceholder")}</option>
                {wards.data?.items.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 font-medium sm:col-span-2">
              {t("addressForm.detail")}
              <input
                name="detail"
                maxLength={255}
                autoComplete="street-address"
                placeholder={t("addressForm.detailPlaceholder")}
                className={field}
              />
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <span id="address-type" className="font-medium">
                {t("addressForm.type")}
              </span>
              <div
                role="radiogroup"
                aria-labelledby="address-type"
                className="flex gap-2"
              >
                {TYPES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={type === value}
                    onClick={() => setType(value)}
                    className="h-8 rounded-sm border border-[#d8ccbe] px-3 text-xs font-medium aria-checked:border-[#247456] aria-checked:bg-[#e3efe8] aria-checked:text-[#247456]"
                  >
                    {t(`checkout.type${value}`)}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#247456] sm:col-span-2">
              <input
                type="checkbox"
                name="isDefault"
                className="size-4 accent-[#247456]"
              />
              {t("addressForm.setDefault")}
            </label>
          </fieldset>
          {locationsFailed && (
            <p role="alert" className="text-[#b42318]">
              {t("addressForm.locationsError")}
            </p>
          )}
          {invalid && (
            <p role="alert" className="text-[#b42318]">
              {t("addressForm.invalid")}
            </p>
          )}
          {save.isError && (
            <p role="alert" className="text-[#b42318]">
              {t("addressForm.saveFailed")}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={save.isPending}
              className={`${outlineButton} border-[#d8ccbe] text-[#252821]`}
              onClick={() => onOpenChange(false)}
            >
              {t("addressForm.cancel")}
            </button>
            <button disabled={save.isPending} className={pillButton}>
              {save.isPending ? t("addressForm.saving") : t("addressForm.save")}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
