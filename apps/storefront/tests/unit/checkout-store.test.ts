import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  hydrateCheckoutStore,
  useCheckoutStore,
} from "@/lib/stores/checkout-store"

const KEY = "checkout-source"

describe("useCheckoutStore", () => {
  beforeEach(() => {
    sessionStorage.clear()
    useCheckoutStore.setState({ source: null, hydrated: false })
  })

  it("ghi nguồn báo giá vào sessionStorage, không ghi cờ hydrated", () => {
    useCheckoutStore
      .getState()
      .setSource({ kind: "cart", cartItemIds: ["11", "12"] })
    expect(JSON.parse(sessionStorage.getItem(KEY) ?? "{}")).toEqual({
      state: { source: { kind: "cart", cartItemIds: ["11", "12"] } },
      version: 0,
    })
    useCheckoutStore.getState().clearSource()
    expect(useCheckoutStore.getState().source).toBeNull()
    expect(sessionStorage.getItem(KEY)).toContain('"source":null')
  })

  it("đọc lại và kiểm tra dữ liệu đã lưu khi hydrate", async () => {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        state: {
          source: {
            kind: "buyNow",
            productId: "5",
            variantId: "7",
            quantity: 2,
          },
        },
        version: 0,
      })
    )
    await hydrateCheckoutStore()
    expect(useCheckoutStore.getState()).toMatchObject({
      hydrated: true,
      source: { kind: "buyNow", productId: "5", variantId: "7", quantity: 2 },
    })
  })

  it("bỏ dữ liệu đã lưu sai định dạng", async () => {
    useCheckoutStore.setState({
      source: { kind: "cart", cartItemIds: ["1"] },
    })
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        state: { source: { kind: "buyNow", productId: "x" } },
        version: 0,
      })
    )
    await hydrateCheckoutStore()
    expect(useCheckoutStore.getState().source).toBeNull()
  })

  it("giữ nguồn trong bộ nhớ khi storage chưa có gì", async () => {
    useCheckoutStore.setState({
      source: { kind: "cart", cartItemIds: ["1"] },
    })
    sessionStorage.clear()
    await hydrateCheckoutStore()
    expect(useCheckoutStore.getState()).toMatchObject({
      hydrated: true,
      source: { kind: "cart", cartItemIds: ["1"] },
    })
  })

  it("vẫn đánh dấu sẵn sàng khi đọc storage lỗi", async () => {
    const rehydrate = vi
      .spyOn(useCheckoutStore.persist, "rehydrate")
      .mockRejectedValueOnce(new Error("blocked"))
    await hydrateCheckoutStore()
    expect(useCheckoutStore.getState().hydrated).toBe(true)
    rehydrate.mockRestore()
  })
})
