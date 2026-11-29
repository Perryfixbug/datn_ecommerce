import "server-only"

import { z } from "zod"
import { env } from "@/lib/env"

const product = z.object({
  productId: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  price: z.string().regex(/^\d+$/),
})
const page = z.object({
  items: z.array(product),
  nextCursor: z.string().nullable(),
})
export type CatalogProduct = z.infer<typeof product>

export async function getCatalog(
  destination: "products" | "search",
  params: URLSearchParams
) {
  try {
    const url = new URL(`/api/v1/${destination}`, env.BACKEND_URL)
    url.search = params.toString()
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
    if (response.status === 404) return { status: "unavailable" } as const
    if (!response.ok) return { status: "error" } as const
    const parsed = page.safeParse(await response.json())
    return parsed.success
      ? ({ status: "ready", ...parsed.data } as const)
      : ({ status: "error" } as const)
  } catch {
    return { status: "error" } as const
  }
}
