"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import {
  categoriesCreateAdminCategory,
  categoriesDeleteAdminCategory,
  categoriesUpdateAdminCategory,
  useCategoriesListAdminCategories,
} from "@shared/api-client/admin"

type Category = Awaited<ReturnType<typeof categoriesCreateAdminCategory>>

function CategoryEditor({
  category,
  options,
  close,
}: {
  category?: Category
  options: Category[]
  close: () => void
}) {
  const client = useQueryClient()
  const [name, setName] = useState(category?.name ?? "")
  const [parentId, setParentId] = useState(category?.parentId ?? "")
  const [confirm, setConfirm] = useState(false)
  const save = useMutation({
    mutationFn: (action: "save" | "delete"): Promise<unknown> => {
      const payload = { name: name.trim(), parentId: parentId || null }
      if (action === "delete" && category)
        return categoriesDeleteAdminCategory(category.categoryId)
      return category
        ? categoriesUpdateAdminCategory(category.categoryId, payload)
        : categoriesCreateAdminCategory(payload)
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: ["/api/v1/admin/catalog/categories"],
      })
      close()
    },
  })

  return (
    <form
      className="grid content-start gap-4 rounded-lg bg-[#f1ede7] p-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim()) save.mutate("save")
      }}
    >
      <h2 className="font-semibold">
        {category ? "Sửa danh mục" : "Thêm danh mục"}
      </h2>
      <label className="grid gap-1 text-sm">
        Tên danh mục
        <input
          className="anha-admin-field"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="grid gap-1 text-sm">
        Danh mục cha
        <select
          className="anha-admin-field"
          value={parentId}
          onChange={(event) => setParentId(event.target.value)}
        >
          <option value="">Danh mục gốc</option>
          {options
            .filter((item) => item.categoryId !== category?.categoryId)
            .map((item) => (
              <option key={item.categoryId} value={item.categoryId}>
                {item.name}
              </option>
            ))}
        </select>
      </label>
      {confirm && <p className="text-sm">Xóa danh mục “{category?.name}”?</p>}
      {save.isError && (
        <p role="alert" className="text-sm text-[#a12520]">
          Không thể cập nhật danh mục. Kiểm tra tên, danh mục cha hoặc sản phẩm
          liên quan.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {category && (
          <button
            type="button"
            className="anha-admin-button"
            disabled={save.isPending}
            onClick={() => (confirm ? save.mutate("delete") : setConfirm(true))}
          >
            {confirm ? "Xác nhận xóa" : "Xóa"}
          </button>
        )}
        <button
          type="button"
          className="anha-admin-button"
          disabled={save.isPending}
          onClick={close}
        >
          Hủy
        </button>
        <button
          type="submit"
          className="anha-admin-button"
          disabled={save.isPending || !name.trim()}
        >
          Lưu
        </button>
      </div>
    </form>
  )
}

export function CategoryManagement() {
  const [editor, setEditor] = useState<Category | "new">()
  const [search, setSearch] = useState("")
  const result = useCategoriesListAdminCategories({ limit: 100 })
  const options = result.data?.items ?? []
  const names = new Map(options.map((item) => [item.categoryId, item.name]))
  const filtered = options.filter((item) =>
    item.name.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))
  )

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h1>Danh mục toàn sàn</h1>
          <p className="anha-admin-muted mt-2 text-sm">
            Phân loại dùng chung khi gian hàng đăng sản phẩm
          </p>
        </div>
        <button
          className="anha-admin-button self-start"
          onClick={() => setEditor("new")}
        >
          Thêm danh mục
        </button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="rounded-lg bg-[#f1ede7] p-5">
          <label className="grid gap-2 text-sm font-medium">
            Tìm danh mục
            <input
              className="anha-admin-field"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {result.isPending && (
            <p role="status" className="mt-4 text-sm">
              Đang tải danh mục…
            </p>
          )}
          {result.isError && (
            <p role="alert" className="mt-4 text-sm">
              Không tải được danh mục.
            </p>
          )}
          {result.data && (
            <>
              <ul className="mt-4 space-y-1">
                {filtered.map((item) => (
                  <li key={item.categoryId}>
                    <button
                      onClick={() => setEditor(item)}
                      aria-pressed={
                        typeof editor === "object" &&
                        editor.categoryId === item.categoryId
                      }
                      className="flex w-full justify-between gap-3 rounded px-3 py-2 text-left text-sm aria-pressed:bg-[#e3eee7]"
                    >
                      <span className="font-semibold">{item.name}</span>
                      <span className="anha-admin-muted">
                        {item.parentId
                          ? (names.get(item.parentId) ?? item.parentId)
                          : "Gốc"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!filtered.length && (
                <p className="mt-4 text-sm">Không có danh mục phù hợp.</p>
              )}
            </>
          )}
        </div>
        {editor && (
          <CategoryEditor
            key={editor === "new" ? "new" : editor.categoryId}
            category={editor === "new" ? undefined : editor}
            options={options}
            close={() => setEditor(undefined)}
          />
        )}
      </div>
    </section>
  )
}
