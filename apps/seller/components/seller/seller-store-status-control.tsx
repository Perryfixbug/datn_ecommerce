"use client"

import {
  getSellerStoresGetStoreQueryKey,
  getSellerStoresListQueryKey,
  useSellerStoresPauseStore,
  useSellerStoresResumeStore,
} from "@shared/api-client/shop"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/components/alert-dialog"
import { cn } from "@shared/ui/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import type { SellerStoreDetails } from "./seller-forms"
import { storeStatusAction } from "./seller-helpers"
import { useSellerMutationErrorMessage } from "./seller-query-state"
import { SellerNotice, sellerButton } from "./seller-ui"

/** S-009: tạm đóng / mở lại gian hàng (R-07); tạm đóng hủy đơn đang mở (R-20). */
export function SellerStoreStatusControl({
  storeId,
  store,
}: {
  storeId: string
  store: SellerStoreDetails
}) {
  const t = useTranslations("seller")
  const queryClient = useQueryClient()
  const errorMessage = useSellerMutationErrorMessage()
  const [confirming, setConfirming] = useState(false)
  const action = storeStatusAction(store.status, store.verificationStatus)

  const onSaved = async (data: SellerStoreDetails, message: string) => {
    queryClient.setQueryData(getSellerStoresGetStoreQueryKey(storeId), data)
    toast.success(message)
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getSellerStoresGetStoreQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerStoresListQueryKey(),
      }),
    ])
  }
  const pause = useSellerStoresPauseStore({
    mutation: {
      onSuccess: async (data) => {
        setConfirming(false)
        await onSaved(data, t("storeStatus.paused"))
      },
      onError: (error) =>
        toast.error(errorMessage(error, t("storeStatus.pauseFailed"))),
    },
  })
  const resume = useSellerStoresResumeStore({
    mutation: {
      onSuccess: (data) => onSaved(data, t("storeStatus.resumed")),
      onError: (error) =>
        toast.error(errorMessage(error, t("storeStatus.resumeFailed"))),
    },
  })

  if (action === "locked")
    return <SellerNotice tone="red">{t("storeStatus.lockedHint")}</SellerNotice>
  if (action === "unverified")
    return (
      <p className="text-sm text-[#6b6863]">
        {t("storeStatus.unverifiedHint")}
      </p>
    )

  if (action === "resume")
    return (
      <div className="space-y-3 text-sm">
        <p className="text-[#6b6863]">{t("storeStatus.resumeHint")}</p>
        <button
          type="button"
          className={sellerButton.small}
          disabled={resume.isPending}
          onClick={() => resume.mutate({ storeId })}
        >
          {resume.isPending
            ? t("storeStatus.resuming")
            : t("storeStatus.resume")}
        </button>
      </div>
    )

  return (
    <div className="space-y-3 text-sm">
      <p className="text-[#6b6863]">{t("storeStatus.pauseHint")}</p>
      <button
        type="button"
        className={sellerButton.small}
        onClick={() => setConfirming(true)}
      >
        {t("storeStatus.pause")}
      </button>
      <AlertDialog
        open={confirming}
        onOpenChange={(open) => !pause.isPending && setConfirming(open)}
      >
        <AlertDialogContent className="bg-[#f9f6f2] text-[#252821] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("storeStatus.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription className="text-[#6b6863]">
              {t("storeStatus.confirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="rounded-full"
              disabled={pause.isPending}
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            {/* Không tự đóng hộp thoại để giữ trạng thái chờ khi gọi API. */}
            <button
              type="button"
              className={cn(sellerButton.danger, "h-9")}
              disabled={pause.isPending}
              onClick={() => pause.mutate({ storeId })}
            >
              {pause.isPending
                ? t("storeStatus.pausing")
                : t("storeStatus.confirm")}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
