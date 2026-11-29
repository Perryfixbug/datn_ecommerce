import {
  AnhaStorefront,
  CatalogSection,
  Hero,
  HighlightedRooms,
  RoomNavigation,
} from "@/components/anha-storefront"
import { getCatalog } from "@/lib/catalog"

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string | string[]; cursor?: string | string[] }>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 100) : ""
  const filters = new URLSearchParams({ limit: "8" })
  if (search) {
    filters.set("q", search)
    filters.set("type", "products")
  }
  if (typeof query.cursor === "string") filters.set("cursor", query.cursor)
  const result = await getCatalog(search ? "search" : "products", filters)

  return (
    <AnhaStorefront
      search={search}
      searchAction={locale === "vi" ? "/" : `/${locale}`}
    >
      <Hero />
      {!search && <HighlightedRooms />}
      <CatalogSection
        title={search ? `Kết quả cho “${search}”` : "Sản phẩm bán chạy"}
        status={result.status}
        products={result.status === "ready" ? result.items : []}
        next={
          result.status === "ready" && result.nextCursor
            ? { q: search || undefined, cursor: result.nextCursor }
            : undefined
        }
      />
      <RoomNavigation />
    </AnhaStorefront>
  )
}
