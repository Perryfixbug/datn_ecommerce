"use client"

import { usePublicCategoriesListPublicCategories } from "@shared/api-client/shop"
import {
  anhaMenuItemActiveClass,
  anhaMenuItemClass,
  anhaMenuPanelClass,
} from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"
import { ChevronDown, Search } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useMemo, useRef, useState } from "react"

import { ui } from "./catalog-ui"

/** Bỏ dấu tiếng Việt để tìm "phong khach" ra "Phòng khách". */
function fold(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .trim()
}

type Option = { categoryId: string; label: string; search: string }

/**
 * Chọn danh mục sàn có ô tìm kiếm thay cho việc nhập mã danh mục. Danh sách lấy
 * từ `GET /api/v1/categories` (danh mục sàn công khai); mỗi mục hiện đường dẫn
 * "Cha › Con". Giá trị trả về vẫn là categoryId để gửi API như trước.
 */
export function PlatformCategoryPicker({
  id,
  value,
  onChange,
  onBlur,
  invalid,
  describedBy,
}: {
  id: string
  value: string
  onChange: (categoryId: string) => void
  onBlur?: () => void
  invalid?: boolean
  describedBy?: string
}) {
  const t = useTranslations("sellerCatalog.form")
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [active, setActive] = useState(0)
  const categories = usePublicCategoriesListPublicCategories({
    query: { staleTime: 5 * 60_000, retry: false },
  })

  const options = useMemo<Option[]>(() => {
    const items = categories.data?.items ?? []
    const byId = new Map(items.map((item) => [item.categoryId, item]))
    return items
      .map((item) => {
        const names = [item.name]
        let parent = item.parentId ? byId.get(item.parentId) : undefined
        for (let depth = 0; parent && depth < 10; depth += 1) {
          names.unshift(parent.name)
          parent = parent.parentId ? byId.get(parent.parentId) : undefined
        }
        const label = names.join(" › ")
        return { categoryId: item.categoryId, label, search: fold(label) }
      })
      .sort((a, b) => a.label.localeCompare(b.label, "vi"))
  }, [categories.data])

  const selected = options.find((option) => option.categoryId === value)
  const needle = fold(text)
  const filtered = needle
    ? options.filter((option) => option.search.includes(needle))
    : options

  function choose(option: Option) {
    onChange(option.categoryId)
    setText("")
    setOpen(false)
  }

  function openList() {
    setOpen(true)
    setActive(
      Math.max(
        0,
        filtered.findIndex((option) => option.categoryId === value)
      )
    )
  }

  const activeOption = open ? filtered[active] : undefined

  return (
    <div className="relative">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6b6863]"
        />
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeOption ? `${listId}-${activeOption.categoryId}` : undefined
          }
          aria-invalid={invalid}
          aria-describedby={describedBy}
          autoComplete="off"
          className={cn(ui.input, "pr-9 pl-9")}
          placeholder={
            categories.isPending
              ? t("loadingCategories")
              : t("platformCategoryPlaceholder")
          }
          value={open ? text : (selected?.label ?? "")}
          disabled={categories.isError}
          onFocus={openList}
          onClick={openList}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onBlur={() => {
            setOpen(false)
            setText("")
            onBlur?.()
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault()
              if (!open) return openList()
              const step = event.key === "ArrowDown" ? 1 : -1
              setActive((current) =>
                filtered.length
                  ? (current + step + filtered.length) % filtered.length
                  : 0
              )
            } else if (event.key === "Enter" && open) {
              event.preventDefault()
              if (activeOption) choose(activeOption)
            } else if (event.key === "Escape") {
              setOpen(false)
              setText("")
            }
          }}
        />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-[#6b6863]"
        />
      </div>
      {categories.isError && (
        <p role="alert" className="mt-1 text-xs text-[#b42318]">
          {t("platformCategoryError")}
        </p>
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label={t("platformCategory")}
        hidden={!open}
        className={cn(
          anhaMenuPanelClass,
          "absolute top-[calc(100%+0.375rem)] right-0 left-0 z-30 grid max-h-72 gap-0.5 overflow-y-auto"
        )}
      >
        {filtered.length === 0 ? (
          <li className="px-3.5 py-2.5 text-sm text-[#6b6863]">
            {categories.isPending
              ? t("loadingCategories")
              : t("platformCategoryEmpty")}
          </li>
        ) : (
          filtered.map((option, index) => (
            <li
              key={option.categoryId}
              id={`${listId}-${option.categoryId}`}
              role="option"
              aria-selected={option.categoryId === value}
              // Giữ focus ở ô tìm kiếm để onBlur không đóng danh sách trước khi chọn.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(option)}
              className={cn(
                anhaMenuItemClass,
                index === active && "bg-[#e4efe7] text-[#246247]",
                option.categoryId === value && anhaMenuItemActiveClass
              )}
            >
              {option.label}
            </li>
          ))
        )}
      </ul>
    </div>
  )
}
