"use client"

import { useCatalogSearchSuggestKeywords } from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { Search } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useId, useState } from "react"
import { useRouter } from "@/i18n/navigation"
import { useDismissable } from "./use-dismissable"

const SUGGEST_DELAY_MS = 250

/**
 * Ô tìm kiếm ở đầu trang có gợi ý từ khóa (C-014, tối đa 8 theo R-23). Form
 * GET vẫn hoạt động khi chưa tải JavaScript.
 */
export function ShopSearchBox({
  search,
  searchAction,
}: {
  search: string
  searchAction: string
}) {
  const t = useTranslations("shop.header")
  const router = useRouter()
  const listId = useId()
  const { open, setOpen, ref } = useDismissable<HTMLFormElement>()
  const [value, setValue] = useState(search)
  const [term, setTerm] = useState(search.trim())
  const [active, setActive] = useState(-1)

  useEffect(() => {
    const timer = setTimeout(() => setTerm(value.trim()), SUGGEST_DELAY_MS)
    return () => clearTimeout(timer)
  }, [value])

  const suggestions = useCatalogSearchSuggestKeywords(
    { q: term, limit: shop.catalogSearchSuggestKeywordsQueryLimitDefault },
    {
      query: {
        enabled: open && term.length > 0,
        staleTime: 30_000,
        retry: false,
      },
    }
  )
  const items = term ? (suggestions.data?.items ?? []) : []
  const expanded = open && items.length > 0

  function choose(keyword: string) {
    setValue(keyword)
    setOpen(false)
    router.push({ pathname: "/search", query: { q: keyword } })
  }

  return (
    <form
      ref={ref}
      role="search"
      action={searchAction}
      className="relative flex h-11 min-w-0 flex-1 items-center gap-3 rounded-sm bg-white px-4 focus-within:ring-2 focus-within:ring-[#65be9c] max-md:order-4 max-md:basis-full"
    >
      <button
        type="submit"
        aria-label={t("searchSubmit")}
        className="text-[#252821]"
      >
        <Search aria-hidden className="size-4" />
      </button>
      <input
        name="q"
        role="combobox"
        aria-label={t("searchLabel")}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          expanded && active >= 0 ? `${listId}-${active}` : undefined
        }
        autoComplete="off"
        placeholder={t("searchPlaceholder")}
        value={value}
        maxLength={shop.catalogSearchSuggestKeywordsQueryQMax}
        required
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setValue(event.target.value)
          setActive(-1)
          setOpen(true)
        }}
        onKeyDown={(event) => {
          if (!expanded) return
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault()
            const step = event.key === "ArrowDown" ? 1 : -1
            setActive((i) => (i + step + items.length) % items.length)
          } else if (event.key === "Enter" && active >= 0) {
            event.preventDefault()
            choose(items[active]!.keyword)
          }
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#252821] outline-none placeholder:text-[#8a857e]"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t("suggestions")}
        hidden={!expanded}
        className="absolute top-[calc(100%+0.25rem)] right-0 left-0 z-30 grid gap-0.5 rounded-md border border-[#ddd5cb] bg-[#fbf8f3] p-1.5 shadow-[0_12px_32px_rgb(37_40_33/0.12)]"
      >
        {items.map((item, index) => (
          <li
            key={item.keyword}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onPointerDown={(event) => {
              event.preventDefault()
              choose(item.keyword)
            }}
            className="cursor-pointer rounded px-3 py-2 text-sm text-[#252821] hover:bg-[#f3efe9] aria-selected:bg-[#e3efe8]"
          >
            {item.keyword}
          </li>
        ))}
      </ul>
    </form>
  )
}
