import { redirect } from "next/navigation"

import { sellerAppHref } from "@/lib/seller-link"

type Props = {
  params: Promise<{ locale: string; path?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * Kênh người bán đã tách sang apps/seller (tuyến ở gốc, bỏ tiền tố `/seller`).
 * Giữ liên kết/bookmark cũ: `/seller/orders?store=7` → `<SELLER_URL>/orders?store=7`.
 */
export default async function LegacySellerRedirect({
  params,
  searchParams,
}: Props) {
  const [{ locale, path = [] }, query] = await Promise.all([
    params,
    searchParams,
  ])
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) search.append(key, item)
    }
  }
  const pathname = `/${path.map(encodeURIComponent).join("/")}`
  const target = new URL(sellerAppHref(pathname, locale))
  target.search = search.toString()
  redirect(target.toString())
}
