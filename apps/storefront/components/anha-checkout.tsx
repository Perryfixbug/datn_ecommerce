"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { z } from "zod"
import { Link } from "@/i18n/navigation"
import { money, readShop } from "@/lib/shop-preview-contract"
import { shopFetch } from "@/lib/shop-fetch"

const amount = z.string().regex(/^\d+$/)
const savedAddresses = z.object({
  items: z.array(
    z.object({
      addressId: z.string(),
      recipientName: z.string(),
      address: z.string(),
    })
  ),
})
const previewResult = z.object({
  checkoutId: z.string(),
  subtotal: amount,
  shippingFee: amount,
  discount: amount,
  total: amount,
  methods: z.array(z.enum(["cod", "qr", "wallet"])),
})
const placement = z.object({
  orderId: z.string(),
  paymentUrl: z.string().url().nullable().optional(),
})
const labels = {
  cod: "Thanh toán khi nhận hàng",
  qr: "Chuyển khoản QR qua VNPay",
  wallet: "Ví Anhà",
}
type Method = keyof typeof labels

async function submit<T>(
  endpoint: string,
  data: object,
  contract: z.ZodType<T>,
  idempotencyKey?: string
) {
  const headers = new Headers({ "Content-Type": "application/json" })
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey)
  const response = await shopFetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  })
  if (response.status === 404) throw new Error("API đặt hàng chưa được mở.")
  if (response.status === 401)
    throw new Error("Vui lòng đăng nhập để đặt hàng.")
  if (!response.ok)
    throw new Error("Không thể hoàn tất yêu cầu. Kiểm tra lựa chọn và thử lại.")
  return contract.parse(await response.json())
}

export function AnhaCheckout({ items }: { items: string[] }) {
  const addresses = useQuery({
    queryKey: ["anha-saved-addresses"],
    queryFn: ({ signal }) => readShop("/me/addresses", savedAddresses, signal),
    enabled: items.length > 0,
    retry: false,
  })
  const [method, setMethod] = useState<Method>()
  const [paymentLinkError, setPaymentLinkError] = useState(false)
  const [requestKey, setRequestKey] = useState<string>()
  const quote = useMutation({
    mutationFn: (addressId: string) =>
      submit(
        "/api/v1/checkout/preview",
        { cartItemIds: items, addressId },
        previewResult
      ),
    onSuccess: (data) => {
      setMethod(data.methods[0])
      setRequestKey(crypto.randomUUID())
    },
  })
  const order = useMutation({
    mutationFn: ({
      checkoutId,
      paymentMethod,
    }: {
      checkoutId: string
      paymentMethod: Method
    }) =>
      submit(
        "/api/v1/orders",
        { checkoutId, paymentMethod },
        placement,
        requestKey
      ),
    onSuccess: (result) => {
      if (!result.paymentUrl) return
      const url = new URL(result.paymentUrl)
      if (url.origin === "https://sandbox.vnpayment.vn")
        window.location.assign(url)
      else setPaymentLinkError(true)
    },
  })
  const estimate = quote.data
  return (
    <section className="anha-shop-width space-y-6 py-10">
      <nav aria-label="Các bước đặt hàng" className="text-sm">
        <Link href="/cart">1. Giỏ hàng</Link> › 2. Voucher › 3. Địa chỉ ›{" "}
        <strong>4. Thanh toán</strong>
      </nav>
      <h1 className="text-4xl font-bold">Thanh toán</h1>
      {!items.length ? (
        <p>
          Chọn ít nhất một sản phẩm từ{" "}
          <Link className="underline" href="/cart">
            giỏ hàng
          </Link>
          .
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-4">
            <form
              className="space-y-3 rounded-md bg-[#f1ede7] p-4"
              onSubmit={(event) => {
                event.preventDefault()
                const addressId = new FormData(event.currentTarget).get(
                  "addressId"
                )
                if (!order.data && typeof addressId === "string" && addressId)
                  quote.mutate(addressId)
              }}
            >
              <h2 className="font-semibold">Địa chỉ nhận hàng</h2>
              <label className="grid max-w-md gap-1 text-sm">
                Chọn địa chỉ đã lưu
                <select
                  name="addressId"
                  required
                  disabled={
                    quote.isPending || order.isPending || Boolean(order.data)
                  }
                  onChange={() => quote.reset()}
                  className="rounded border border-[#ded3c6] bg-[#f9f6f2] p-2"
                >
                  <option value="">Chọn địa chỉ</option>
                  {addresses.data?.items.map((item) => (
                    <option key={item.addressId} value={item.addressId}>
                      {item.recipientName} · {item.address}
                    </option>
                  ))}
                </select>
              </label>
              {addresses.isPending && <p role="status">Đang tải địa chỉ…</p>}
              {addresses.isError && (
                <p role="alert">{addresses.error.message}</p>
              )}
              {addresses.data?.items.length === 0 && (
                <p>Chưa có địa chỉ giao hàng.</p>
              )}
              <button
                disabled={
                  !addresses.data?.items.length ||
                  quote.isPending ||
                  order.isPending ||
                  Boolean(order.data)
                }
                className="rounded border border-[#ded3c6] px-4 py-2 text-sm font-semibold"
              >
                Tính tổng thanh toán
              </button>
              {quote.isError && <p role="alert">{quote.error.message}</p>}
            </form>
            {estimate && (
              <fieldset
                className="space-y-3 rounded-md bg-[#f1ede7] p-4"
                disabled={order.isPending || Boolean(order.data)}
              >
                <legend className="pt-4 font-semibold">
                  Phương thức thanh toán
                </legend>
                {estimate.methods.map((value) => (
                  <label
                    key={value}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="method"
                      checked={method === value}
                      onChange={() => setMethod(value)}
                    />
                    {labels[value]}
                  </label>
                ))}
              </fieldset>
            )}
          </div>
          <aside className="space-y-3 rounded-md border border-[#ded3c6] p-4">
            <h2 className="font-semibold">Tóm tắt đơn hàng</h2>
            {estimate ? (
              <dl className="space-y-2 text-sm">
                {(
                  [
                    ["Tiền hàng", estimate.subtotal],
                    ["Phí vận chuyển", estimate.shippingFee],
                    ["Giảm từ voucher", estimate.discount],
                    ["Tổng thanh toán", estimate.total],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt>{label}</dt>
                    <dd className="font-semibold">
                      {money.format(BigInt(value))}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm">
                Chọn địa chỉ để lấy báo giá từ hệ thống.
              </p>
            )}
            <button
              type="button"
              className="w-full rounded-full bg-[#65b99e] px-4 py-2 text-sm font-semibold disabled:opacity-50"
              disabled={
                !estimate ||
                !method ||
                !requestKey ||
                quote.isPending ||
                order.isPending ||
                Boolean(order.data)
              }
              onClick={() => {
                if (estimate && method)
                  order.mutate({
                    checkoutId: estimate.checkoutId,
                    paymentMethod: method,
                  })
              }}
            >
              Đặt hàng
            </button>
            {order.isError && <p role="alert">{order.error.message}</p>}
            {order.data && (
              <p role="status">
                Đơn hàng {order.data.orderId} đã được ghi nhận.{" "}
                <Link href="/orders" className="font-semibold text-[#21664e]">
                  Xem lịch sử đơn hàng
                </Link>
              </p>
            )}
            {paymentLinkError && (
              <p role="alert">Không thể mở trang thanh toán VNPay sandbox.</p>
            )}
          </aside>
        </div>
      )}
    </section>
  )
}
