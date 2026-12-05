import type {
  BuyerOrdersGetBuyerOrderQueryResult,
  BuyerOrdersGetBuyerReturnQueryResult,
  BuyerOrdersListBuyerOrdersQueryResult,
  BuyerWalletGetSummaryQueryResult,
  BuyerWalletListTransactionsQueryResult,
  CheckoutListStoreVouchersQueryResult,
  CheckoutOrdersPlaceMutationBody,
  CheckoutOrdersPlaceMutationResult,
  CheckoutPreviewMutationBody,
  CheckoutPreviewMutationResult,
} from "@shared/api-client/shop"

// Kiểu dữ liệu màn hình suy ra từ client sinh tự động, không viết tay lại
// hợp đồng HTTP.

export type CheckoutQuote = CheckoutPreviewMutationResult
export type PreviewInput = CheckoutPreviewMutationBody
export type QuoteGroup = CheckoutQuote["groups"][number]
export type AppliedVoucher = NonNullable<QuoteGroup["voucher"]>
export type VoucherOption =
  CheckoutListStoreVouchersQueryResult["items"][number]
export type PaymentMethod = CheckoutOrdersPlaceMutationBody["paymentMethod"]
export type OrderPlacement = CheckoutOrdersPlaceMutationResult

export type BuyerOrderSummary =
  BuyerOrdersListBuyerOrdersQueryResult["items"][number]
export type BuyerOrderDetail = BuyerOrdersGetBuyerOrderQueryResult
export type OrderStatus = BuyerOrderSummary["status"]
export type BuyerOrderAction = BuyerOrderDetail["availableActions"][number]
export type OrderEvent = BuyerOrderDetail["timeline"][number]
export type OrderRefund = NonNullable<BuyerOrderDetail["refund"]>
export type ReturnDetail = BuyerOrdersGetBuyerReturnQueryResult
export type ReturnStatus = ReturnDetail["status"]
export type ReturnFeeBearer = ReturnDetail["returnShippingFeeBearer"]

export type WalletTransaction =
  BuyerWalletListTransactionsQueryResult["items"][number]
export type WalletTransactionType = WalletTransaction["type"]
export type WalletSummary = BuyerWalletGetSummaryQueryResult
