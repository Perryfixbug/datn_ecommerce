import { describe, expect, it } from "vitest"

import { getSafeNext, splitLocale } from "@/lib/locale-path"

describe("splitLocale", () => {
  it("separates a locale prefix from the rest of the path", () => {
    expect(splitLocale("/en/orders")).toEqual({
      locale: "en",
      path: "/orders",
    })
  })

  it("maps a bare locale to the root path", () => {
    expect(splitLocale("/en")).toEqual({ locale: "en", path: "/" })
  })

  it("leaves an unprefixed path untouched", () => {
    expect(splitLocale("/orders")).toEqual({
      locale: null,
      path: "/orders",
    })
  })

  it("does not treat a path that merely starts with the locale letters as a prefix", () => {
    expect(splitLocale("/enterprise")).toEqual({
      locale: null,
      path: "/enterprise",
    })
  })
})

describe("getSafeNext", () => {
  it("keeps a same-origin path", () => {
    expect(getSafeNext("/orders")).toBe("/orders")
  })

  it("preserves the query string of the requested page", () => {
    expect(getSafeNext("/orders?status=ChoXacNhan")).toBe(
      "/orders?status=ChoXacNhan"
    )
  })

  // Regression: `useRouter` from `@/i18n/navigation` re-applies the locale
  // prefix, so returning `/en/orders` verbatim navigated to /en/en/orders.
  it("strips the locale prefix so the i18n router does not double it", () => {
    expect(getSafeNext("/en/orders")).toBe("/orders")
  })

  it.each([
    ["an absolute URL", "https://evil.com"],
    ["a protocol-relative URL", "//evil.com"],
    ["a backslash-escaped path", "/\\evil.com"],
    ["a relative path", "orders"],
  ])("falls back to the default target for %s", (_label, raw) => {
    expect(getSafeNext(raw)).toBe("/")
  })

  it("falls back to the default target when the param is absent", () => {
    expect(getSafeNext(null)).toBe("/")
  })
})
