"use client"

import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import type { z } from "zod"
import { Link } from "@/i18n/navigation"
import {
  money,
  writeShop,
  type productDetail,
} from "@/lib/shop-preview-contract"

export function AnhaProduct({
  product,
}: {
  product: z.infer<typeof productDetail>
}) {
  const [image, setImage] = useState(0)
  const [selection, setSelection] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const variant = product.variants[selection]
  const pictures = product.images.filter((url) => /^https?:\/\//i.test(url))
  const add = useMutation({
    mutationFn: (variantId: string) =>
      writeShop("/cart/items", "POST", {
        productId: product.productId,
        variantId,
        quantity,
      }),
  })
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <div>
        {pictures[image] && (
          <div
            role="img"
            aria-label={product.name}
            className="aspect-square rounded-lg bg-[#eee9e0] bg-cover bg-center"
            style={{
              backgroundImage: `url(${JSON.stringify(pictures[image])})`,
            }}
          />
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {pictures.map((url, index) => (
            <button
              type="button"
              key={url}
              aria-label={`Ảnh ${index + 1}`}
              aria-pressed={index === image}
              onClick={() => setImage(index)}
              className="size-16 rounded border bg-cover bg-center aria-pressed:border-[#257755]"
              style={{ backgroundImage: `url(${JSON.stringify(url)})` }}
            />
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <p className="text-sm font-semibold text-[#21664e]">
          {product.storeName}
        </p>
        <h1 className="text-4xl font-bold tracking-tight">{product.name}</h1>
        {variant && (
          <p className="text-2xl font-bold">
            {money.format(BigInt(variant.price))}
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Phân loại</legend>
          {product.variants.map((item, index) => (
            <button
              type="button"
              className="mr-2 rounded border border-[#ddd2c3] px-3 py-2 text-sm aria-pressed:bg-[#e3eee7]"
              aria-pressed={selection === index}
              key={item.variantId}
              onClick={() => {
                setSelection(index)
                setQuantity(1)
                add.reset()
              }}
            >
              {item.name}
            </button>
          ))}
        </fieldset>
        {variant && (
          <p className="text-sm">
            {variant.stock > 0 ? `Còn ${variant.stock} sản phẩm` : "Hết hàng"}
          </p>
        )}
        <form
          className="flex flex-wrap gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (variant && quantity > 0 && quantity <= variant.stock)
              add.mutate(variant.variantId)
          }}
        >
          <label className="flex items-center gap-2 text-sm">
            Số lượng
            <input
              type="number"
              min={1}
              max={variant?.stock || 1}
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              className="w-20 rounded border border-[#ddd2c3] px-2 py-2"
            />
          </label>
          <button
            className="min-w-44 flex-1 rounded-md bg-[#65b99e] px-4 py-2 text-sm font-semibold disabled:opacity-50"
            disabled={
              !variant ||
              quantity < 1 ||
              quantity > variant.stock ||
              add.isPending
            }
          >
            Thêm vào giỏ hàng
          </button>
        </form>
        {add.isError && <p role="alert">{add.error.message}</p>}
        {add.isSuccess && (
          <p role="status">
            Đã thêm sản phẩm.{" "}
            <Link href="/cart" className="font-semibold text-[#21664e]">
              Xem giỏ hàng
            </Link>
          </p>
        )}
        <section className="border-t border-[#ddd2c3] pt-4">
          <h2 className="font-semibold">Mô tả sản phẩm</h2>
          <p className="mt-2 text-sm whitespace-pre-wrap">
            {product.description ?? "Chưa có mô tả."}
          </p>
        </section>
      </div>
    </div>
  )
}
