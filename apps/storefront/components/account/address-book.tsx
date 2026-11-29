"use client"

import { useQueryClient } from "@tanstack/react-query"
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/components/alert-dialog"
import {
  getBuyerProfileListAddressesQueryKey,
  useBuyerProfileDeleteAddress,
  useBuyerProfileSetDefaultAddress,
  type BuyerProfileListAddressesQueryResult,
} from "@shared/api-client/shop"

import {
  addressToFormValues,
  type AddressFormValues,
} from "@/lib/validation/account"
import { AddressForm } from "./address-form"
import { linkClass, outlineButtonClass, useApiErrorText } from "./form-controls"
import { AccountLoadError, AccountSkeleton } from "./query-state"
import { useAccountAddresses, useSaveAddress } from "./use-account"

type Address = BuyerProfileListAddressesQueryResult["items"][number]
type View =
  | { mode: "list" }
  | { mode: "add" }
  | { mode: "edit"; address: Address }

/** Ô bản đồ minh họa: chưa tích hợp nhà cung cấp bản đồ. */
function MapPanel({
  title,
  caption,
  children,
}: {
  title: string
  caption: string
  children?: React.ReactNode
}) {
  return (
    <aside className="rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#252821]">
        <MapPin aria-hidden="true" className="size-4 text-[#247456]" />
        {title}
      </h2>
      <div
        aria-hidden="true"
        className="relative h-[244px] overflow-hidden rounded-md bg-[#e8ebe3] bg-[linear-gradient(115deg,transparent_46%,#fbf8f3_46%,#fbf8f3_50%,transparent_50%),linear-gradient(8deg,transparent_58%,#fbf8f3_58%,#fbf8f3_61%,transparent_61%),linear-gradient(80deg,transparent_30%,#fbf8f3_30%,#fbf8f3_33%,transparent_33%)]"
      >
        <div className="absolute inset-y-0 right-0 w-1/4 bg-[#cfe3e6]" />
        <span className="absolute top-1/2 left-1/2 grid size-7 -translate-1/2 place-items-center rounded-full bg-[#247456] text-xs font-semibold text-white">
          1
        </span>
      </div>
      {children}
      <p className="mt-2 text-xs text-[#6b6863]">{caption}</p>
    </aside>
  )
}

function AddressCard({
  address,
  onEdit,
  onDelete,
  onSetDefault,
  settingDefault,
}: {
  address: Address
  onEdit: () => void
  onDelete: () => void
  onSetDefault: () => void
  settingDefault: boolean
}) {
  const t = useTranslations("account.addresses")
  const tType = useTranslations("account.addressForm.types")
  const type =
    address.type === "NhaRieng" || address.type === "VanPhong"
      ? tType(address.type)
      : address.type
  return (
    <li className="rounded-lg bg-[#f3efe9] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#252821]">
          <MapPin aria-hidden="true" className="size-4 shrink-0" />
          <span>
            {address.recipientName}
            <span className="mx-1.5 text-[#6b6863]">·</span>
            {address.phone}
          </span>
        </p>
        <div className="flex gap-1.5">
          {type && (
            <span className="rounded bg-[#ede3d4] px-2 py-0.5 text-[11px] font-semibold text-[#6b6863]">
              {type}
            </span>
          )}
          {address.isDefault && (
            <span className="rounded bg-[#e3eee6] px-2 py-0.5 text-[11px] font-semibold text-[#247456]">
              {t("default")}
            </span>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-[#6b6863]">{address.address}</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {!address.isDefault && (
          <button
            type="button"
            onClick={onSetDefault}
            disabled={settingDefault}
            className={`${outlineButtonClass} h-8 rounded-md px-3 text-xs text-[#252821]`}
          >
            {t("setDefault")}
          </button>
        )}
        <button
          type="button"
          onClick={onEdit}
          className={`${outlineButtonClass} h-8 rounded-md px-3 text-xs`}
        >
          <Pencil aria-hidden="true" className="size-3.5" />
          {t("edit")}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className={`${outlineButtonClass} h-8 rounded-md px-3 text-xs text-[#b42318]`}
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          {t("delete")}
        </button>
      </div>
    </li>
  )
}

// "Sổ địa chỉ": danh sách GET /api/v1/me/addresses, thêm (POST), sửa (PATCH),
// xóa (DELETE, có hộp thoại xác nhận) và đặt mặc định (POST .../default).
export function AddressBook() {
  const t = useTranslations("account.addresses")
  const tForm = useTranslations("account.addressForm")
  const tCommon = useTranslations("account.common")
  const apiError = useApiErrorText()
  const client = useQueryClient()
  const addresses = useAccountAddresses()
  const { save, isPending: saving } = useSaveAddress()
  const [view, setView] = useState<View>({ mode: "list" })
  const [pendingDelete, setPendingDelete] = useState<Address>()
  const refresh = () =>
    client.invalidateQueries({
      queryKey: getBuyerProfileListAddressesQueryKey(),
    })
  const remove = useBuyerProfileDeleteAddress({
    mutation: { onSettled: refresh },
  })
  const setDefault = useBuyerProfileSetDefaultAddress({
    mutation: { onSettled: refresh },
  })
  const items = addresses.data?.items ?? []
  const defaultAddress = items.find((item) => item.isDefault)

  async function submit(values: AddressFormValues) {
    if (view.mode === "edit") {
      await save(values, view.address.addressId, view.address.isDefault)
      toast.success(t("updated"))
    } else {
      await save(values)
      toast.success(t("created"))
    }
    setView({ mode: "list" })
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      await remove.mutateAsync({ addressId: pendingDelete.addressId })
      toast.success(t("deleted"))
      setPendingDelete(undefined)
    } catch (error) {
      toast.error(apiError(error, t("deleteFailed")))
    }
  }

  async function makeDefault(address: Address) {
    try {
      await setDefault.mutateAsync({ addressId: address.addressId })
      toast.success(t("defaultSet"))
    } catch (error) {
      toast.error(apiError(error, t("defaultFailed")))
    }
  }

  if (view.mode !== "list")
    return (
      <section className="mt-6">
        <h1 className="text-[32px] font-bold tracking-tight text-[#252821]">
          {view.mode === "edit" ? t("editTitle") : t("addTitle")}
        </h1>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <AddressForm
            key={view.mode === "edit" ? view.address.addressId : "new"}
            defaultValues={
              view.mode === "edit"
                ? addressToFormValues(view.address)
                : undefined
            }
            showDefaultToggle={view.mode === "add" || !view.address.isDefault}
            onSubmit={submit}
            onCancel={() => setView({ mode: "list" })}
            pending={saving}
            submitLabel={
              view.mode === "edit" ? tForm("saveChanges") : tForm("save")
            }
            errorFallback={t("saveFailed")}
          />
          <MapPanel title={t("deliveryLocation")} caption={t("mapHint")} />
        </div>
      </section>
    )

  return (
    <section className="mt-6">
      <h1 className="text-[32px] font-bold tracking-tight text-[#252821]">
        {t("title")}
      </h1>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          {addresses.isPending ? (
            <AccountSkeleton rows={2} />
          ) : addresses.isError ? (
            <AccountLoadError
              title={t("loadFailed")}
              error={addresses.error}
              onRetry={() => void addresses.refetch()}
            />
          ) : items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#d8ccbe] bg-[#fbf8f3] p-6 text-center text-sm text-[#6b6863]">
              {t("empty")}
            </p>
          ) : (
            <ul className="grid gap-3">
              {items.map((address) => (
                <AddressCard
                  key={address.addressId}
                  address={address}
                  onEdit={() => setView({ mode: "edit", address })}
                  onDelete={() => setPendingDelete(address)}
                  onSetDefault={() => void makeDefault(address)}
                  settingDefault={setDefault.isPending}
                />
              ))}
            </ul>
          )}
          {!addresses.isError && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setView({ mode: "add" })}
                disabled={addresses.isPending}
                className={`${linkClass} inline-flex items-center gap-1.5 text-sm disabled:opacity-60`}
              >
                {t("add")}
                <Plus aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}
        </div>
        <MapPanel title={t("defaultLocation")} caption={t("mapUnavailable")}>
          {defaultAddress && (
            <div className="mt-2 text-xs">
              <p className="font-semibold text-[#247456]">
                {defaultAddress.type === "VanPhong" ||
                defaultAddress.type === "NhaRieng"
                  ? tForm(`types.${defaultAddress.type}`)
                  : defaultAddress.recipientName}
              </p>
              <p className="text-[#6b6863]">{defaultAddress.address}</p>
            </div>
          )}
        </MapPanel>
      </div>
      <AlertDialog
        open={pendingDelete !== undefined}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setPendingDelete(undefined)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmDeleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmDeleteDescription", {
                name: pendingDelete?.recipientName ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              {tCommon("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault()
                void confirmDelete()
              }}
            >
              {remove.isPending ? t("deleting") : t("confirmDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
