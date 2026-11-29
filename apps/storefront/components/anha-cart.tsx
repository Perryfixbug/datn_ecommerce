"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "@/i18n/navigation"
import {
  cartResult,
  money,
  readShop,
  writeShop,
} from "@/lib/shop-preview-contract"

export function AnhaCart() {
  const client = useQueryClient()
  const result = useQuery({
    queryKey: ["anha-cart"],
    queryFn: ({ signal }) => readShop("/cart", cartResult, signal),
    retry: false,
  })
  const [selected, setSelected] = useState<string[]>([])
  const mutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity?: number }) =>
      writeShop(
        `/cart/items/${encodeURIComponent(itemId)}`,
        quantity == null ? "DELETE" : "PATCH",
        quantity == null ? undefined : { quantity }
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["anha-cart"] }),
  })
  const chosen =
    result.data?.groups.flatMap((group) =>
      group.items.filter((item) => selected.includes(item.itemId))
    ) ?? []
  const total = chosen.reduce(
    (sum, item) => sum + BigInt(item.price) * BigInt(item.quantity),
    0n
  )
  return (
    <section className="anha-shop-width space-y-6 py-10">
      <nav aria-label="Các bước đặt hàng" className="text-sm">
        <strong>1. Giỏ hàng</strong> › 2. Voucher › 3. Địa chỉ › 4. Thanh toán
      </nav>
      <h1 className="text-4xl font-bold">Giỏ hàng</h1>
      {result.isPending && <p role="status">Đang tải giỏ hàng…</p>}
      {result.isError && <p role="alert">{result.error.message}</p>}
      {mutation.isError && <p role="alert">{mutation.error.message}</p>}
      {result.data && (
        <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-4">
            {result.data.groups.map((group) => (
              <section
                key={group.storeId}
                className="rounded-md bg-[#f1ede7] p-4"
              >
                <h2 className="font-semibold">{group.storeName}</h2>
                <ul className="mt-3 divide-y divide-[#ded3c6]">
                  {group.items.map((item) => (
                    <li
                      key={item.itemId}
                      className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
                    >
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selected.includes(item.itemId)}
                          onChange={(event) =>
                            setSelected((ids) =>
                              event.target.checked
                                ? [...ids, item.itemId]
                                : ids.filter((id) => id !== item.itemId)
                            )
                          }
                        />
                        <span>
                          <strong className="block">{item.name}</strong>
                          {item.variantName}
                          <span className="block font-semibold text-[#21664e]">
                            {money.format(BigInt(item.price))}
                          </span>
                        </span>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="rounded-sm border px-2"
                          aria-label={`Giảm số lượng ${item.name}`}
                          disabled={item.quantity <= 1 || mutation.isPending}
                          onClick={() =>
                            mutation.mutate({
                              itemId: item.itemId,
                              quantity: item.quantity - 1,
                            })
                          }
                        >
                          −
                        </button>
                        {item.quantity}
                        <button
                          type="button"
                          className="rounded-sm border px-2"
                          aria-label={`Tăng số lượng ${item.name}`}
                          disabled={mutation.isPending}
                          onClick={() =>
                            mutation.mutate({
                              itemId: item.itemId,
                              quantity: item.quantity + 1,
                            })
                          }
                        >
                          +
                        </button>
                        <button
                          type="button"
                          disabled={mutation.isPending}
                          className="px-2 underline"
                          onClick={() =>
                            mutation.mutate({ itemId: item.itemId })
                          }
                        >
                          Xóa
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {!result.data.groups.length && <p>Giỏ hàng của bạn đang trống.</p>}
          </div>
          <aside className="space-y-3 rounded-md border border-[#ded3c6] p-4">
            <h2 className="font-semibold">Tóm tắt đơn hàng</h2>
            <p className="flex justify-between gap-3 text-sm">
              <span>Tiền hàng đã chọn</span>
              <strong>{money.format(total)}</strong>
            </p>
            <p className="text-sm text-[#655f57]">
              Phí giao hàng và ưu đãi được xác định ở bước đặt hàng.
            </p>
            {chosen.length > 0 && (
              <Link
                className="block rounded-full bg-[#65b99e] px-4 py-2 text-center text-sm font-semibold"
                href={{
                  pathname: "/checkout",
                  query: { items: chosen.map((item) => item.itemId).join(",") },
                }}
              >
                Tiếp tục đặt hàng
              </Link>
            )}
          </aside>
        </div>
      )}
      <Link
        href="/"
        className="inline-block text-sm font-semibold text-[#21664e]"
      >
        ‹ Tiếp tục mua sắm
      </Link>
    </section>
  )
}
