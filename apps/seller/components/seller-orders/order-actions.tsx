"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { useSellerMutationErrorMessage } from "@/components/seller/seller-query-state"

import {
  ConfirmActionDialog,
  RefuseReturnDialog,
  RejectOrderDialog,
  ShipOrderDialog,
} from "./order-dialogs"
import { refusalPayload, shipmentPayload } from "./order-helpers"
import { useSellerOrderActions } from "./use-seller-order-actions"

type OrderDialogKind =
  | "confirm"
  | "reject"
  | "ship"
  | "acceptReturn"
  | "refuseReturn"
  | "confirmReturnReceipt"

interface Target {
  kind: OrderDialogKind
  orderId: string
  /** Mã hiển thị: mã đơn shop hoặc mã hoàn hàng. */
  code: string
  /** Số URL shop còn được thêm khi từ chối hoàn hàng. */
  maxUrls?: number
}

/**
 * Quản lý hộp thoại thao tác đơn/hoàn hàng và mutation tương ứng. Trả về hàm
 * mở hộp thoại và phần tử hộp thoại để đặt trong màn hình.
 */
export function useOrderActionDialogs(storeId: string) {
  const t = useTranslations("sellerOrders")
  const errorMessage = useSellerMutationErrorMessage()
  const actions = useSellerOrderActions(storeId)
  const [target, setTarget] = useState<Target | null>(null)

  const mutation = target ? actions[target.kind] : undefined
  const pending = mutation?.isPending ?? false
  const error = mutation?.error
    ? errorMessage(mutation.error, t("common.actionError"))
    : undefined

  const open = (next: Target) => {
    actions[next.kind].reset()
    setTarget(next)
  }
  const close = () => setTarget(null)
  const done = (message: string) => () => {
    toast.success(message)
    setTarget(null)
  }

  const kind = target?.kind
  const code = target?.code ?? ""
  const ids = { storeId, orderId: target?.orderId ?? "" }
  const base = { code, pending, error, onClose: close }

  const confirmCopy =
    kind === "acceptReturn"
      ? {
          title: t("returnActions.acceptTitle", { code }),
          description: t("returnActions.acceptBody"),
          label: t("returnActions.accept"),
        }
      : kind === "confirmReturnReceipt"
        ? {
            title: t("returnActions.receiptTitle", { code }),
            description: t("returnActions.receiptBody"),
            label: t("returnActions.receipt"),
          }
        : {
            title: t("actions.confirmTitle", { code }),
            description: t("actions.confirmBody"),
            label: t("actions.confirm"),
          }

  const dialogs = (
    <>
      <ConfirmActionDialog
        open={
          kind === "confirm" ||
          kind === "acceptReturn" ||
          kind === "confirmReturnReceipt"
        }
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.label}
        pending={pending}
        error={error}
        onClose={close}
        onConfirm={() => {
          if (kind === "acceptReturn")
            actions.acceptReturn.mutate(ids, {
              onSuccess: done(t("returnActions.accepted")),
            })
          else if (kind === "confirmReturnReceipt")
            actions.confirmReturnReceipt.mutate(ids, {
              onSuccess: done(t("returnActions.received")),
            })
          else
            actions.confirm.mutate(ids, {
              onSuccess: done(t("actions.confirmed")),
            })
        }}
      />
      <RejectOrderDialog
        {...base}
        open={kind === "reject"}
        onSubmit={(reason) =>
          actions.reject.mutate(
            { ...ids, data: { reason } },
            { onSuccess: done(t("actions.rejected")) }
          )
        }
      />
      <ShipOrderDialog
        {...base}
        open={kind === "ship"}
        onSubmit={(trackingCode) =>
          actions.ship.mutate(
            { ...ids, data: shipmentPayload(trackingCode) },
            { onSuccess: done(t("actions.shipped")) }
          )
        }
      />
      <RefuseReturnDialog
        {...base}
        open={kind === "refuseReturn"}
        maxUrls={target?.maxUrls ?? 0}
        onSubmit={(reason, urls) =>
          actions.refuseReturn.mutate(
            { ...ids, data: refusalPayload(reason, urls) },
            { onSuccess: done(t("returnActions.refused")) }
          )
        }
      />
    </>
  )

  return { open, dialogs }
}
