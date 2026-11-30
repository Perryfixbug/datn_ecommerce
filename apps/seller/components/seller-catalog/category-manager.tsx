"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  getCatalogCategoriesListQueryKey,
  getProductsListQueryKey,
  useCatalogCategoriesCreate,
  useCatalogCategoriesList,
  useCatalogCategoriesRemove,
  useCatalogCategoriesUpdate,
  useProductsList,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, ChevronRight, Dot, Plus, Search } from "lucide-react"
import { useTranslations } from "next-intl"
import { useDeferredValue, useState } from "react"
import { Controller, useForm, useWatch, type Path } from "react-hook-form"
import { toast } from "sonner"

import { formatPrice } from "./catalog-format"
import {
  Card,
  ConfirmDialog,
  EmptyPanel,
  ErrorPanel,
  FieldError,
  ImagePreview,
  LoadingPanel,
  notifyError,
  Spinner,
  ui,
} from "./catalog-ui"
import {
  buildCategoryTree,
  CATEGORY_NAME_MAX,
  categoryFormSchema,
  categoryToFormValues,
  emptyCategoryForm,
  parentOptions,
  toCategoryInput,
  toCategoryUpdate,
  type CategoryFormValues,
} from "./category-tree"
import type { SellerCatalogCategory } from "./catalog-types"

type Selection =
  | { mode: "create"; parentId: string }
  | { mode: "edit"; id: string }
  | null

/** Danh mục cửa hàng hai cấp theo khung Figma "Danh mục cửa hàng". */
export function CategoryManager({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerCatalog.categories")
  const query = useCatalogCategoriesList(storeId)
  const [selection, setSelection] = useState<Selection>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const items = query.data?.items ?? []
  const tree = buildCategoryTree(items)
  const editing =
    selection?.mode === "edit"
      ? items.find((item) => item.categoryId === selection.id)
      : undefined
  const effective: Selection =
    selection?.mode === "edit" && !editing ? null : selection

  const toggleCollapse = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={ui.pageTitle}>{t("title")}</h1>
        <button
          type="button"
          className={ui.primary}
          disabled={query.isPending || query.isError}
          onClick={() => setSelection({ mode: "create", parentId: "" })}
        >
          <Plus className="size-4" aria-hidden />
          {t("add")}
        </button>
      </div>

      {query.isPending ? (
        <LoadingPanel />
      ) : query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card title={t("treeTitle")} description={t("treeHint")}>
            {tree.length === 0 ? (
              <EmptyPanel
                title={t("empty")}
                description={t("emptyDescription")}
              />
            ) : (
              <ul className="space-y-1" role="tree" aria-label={t("treeTitle")}>
                {tree.map((node) => {
                  const open = !collapsed.has(node.category.categoryId)
                  return (
                    <li
                      key={node.category.categoryId}
                      role="treeitem"
                      aria-expanded={node.children.length ? open : undefined}
                      aria-selected={
                        effective?.mode === "edit" &&
                        effective.id === node.category.categoryId
                      }
                    >
                      <TreeRow
                        category={node.category}
                        selected={
                          effective?.mode === "edit" &&
                          effective.id === node.category.categoryId
                        }
                        expandable={node.children.length > 0}
                        open={open}
                        onToggle={() =>
                          toggleCollapse(node.category.categoryId)
                        }
                        onSelect={() =>
                          setSelection({
                            mode: "edit",
                            id: node.category.categoryId,
                          })
                        }
                        onAddChild={() =>
                          setSelection({
                            mode: "create",
                            parentId: node.category.categoryId,
                          })
                        }
                        addChildLabel={t("addChild", {
                          name: node.category.name,
                        })}
                      />
                      {open && node.children.length > 0 && (
                        <ul role="group" className="mt-1 space-y-1">
                          {node.children.map((child) => (
                            <li
                              key={child.categoryId}
                              role="treeitem"
                              aria-selected={
                                effective?.mode === "edit" &&
                                effective.id === child.categoryId
                              }
                            >
                              <TreeRow
                                category={child}
                                level={2}
                                selected={
                                  effective?.mode === "edit" &&
                                  effective.id === child.categoryId
                                }
                                onSelect={() =>
                                  setSelection({
                                    mode: "edit",
                                    id: child.categoryId,
                                  })
                                }
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          {effective ? (
            <CategoryEditor
              key={
                effective.mode === "edit"
                  ? effective.id
                  : `new-${effective.parentId}`
              }
              storeId={storeId}
              categories={items}
              category={editing}
              initialParentId={
                effective.mode === "create" ? effective.parentId : ""
              }
              onSaved={(id) => setSelection({ mode: "edit", id })}
              onDeleted={() => setSelection(null)}
              onCancel={() => setSelection(null)}
            />
          ) : (
            <Card>
              <p className={ui.muted}>{t("selectHint")}</p>
            </Card>
          )}
        </div>
      )}
    </section>
  )
}

function TreeRow({
  category,
  level = 1,
  selected,
  expandable,
  open,
  onToggle,
  onSelect,
  onAddChild,
  addChildLabel,
}: {
  category: SellerCatalogCategory
  level?: 1 | 2
  selected: boolean
  expandable?: boolean
  open?: boolean
  onToggle?: () => void
  onSelect: () => void
  onAddChild?: () => void
  addChildLabel?: string
}) {
  const t = useTranslations("sellerCatalog.categories")
  return (
    <div
      className={cn(
        "group flex items-center gap-1 rounded-lg pr-3 text-sm transition",
        level === 2 && "pl-8",
        selected
          ? "bg-[#e8f3ee] font-semibold text-[#163a2d]"
          : "hover:bg-[#fbf8f3]"
      )}
    >
      {expandable ? (
        <button
          type="button"
          className="inline-flex size-8 items-center justify-center text-[#6b6863]"
          aria-label={
            open
              ? t("collapse", { name: category.name })
              : t("expand", { name: category.name })
          }
          onClick={onToggle}
        >
          {open ? (
            <ChevronDown className="size-4" aria-hidden />
          ) : (
            <ChevronRight className="size-4" aria-hidden />
          )}
        </button>
      ) : (
        <span className="inline-flex size-8 items-center justify-center text-[#b8ada0]">
          <Dot className="size-5" aria-hidden />
        </span>
      )}
      <button
        type="button"
        className="min-w-0 flex-1 truncate py-2.5 text-left"
        onClick={onSelect}
      >
        {category.name}
      </button>
      {onAddChild && (
        <button
          type="button"
          className={cn(
            ui.iconButton,
            "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          )}
          aria-label={addChildLabel}
          title={addChildLabel}
          onClick={onAddChild}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      )}
      <span className="w-10 text-right text-[#6b6863] tabular-nums">
        {category.productCount}
      </span>
    </div>
  )
}

function CategoryEditor({
  storeId,
  categories,
  category,
  initialParentId,
  onSaved,
  onDeleted,
  onCancel,
}: {
  storeId: string
  categories: SellerCatalogCategory[]
  category?: SellerCatalogCategory
  initialParentId: string
  onSaved: (id: string) => void
  onDeleted: () => void
  onCancel: () => void
}) {
  const t = useTranslations("sellerCatalog.categories")
  const tc = useTranslations("sellerCatalog.common")
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: category
      ? categoryToFormValues(category)
      : emptyCategoryForm(initialParentId),
  })
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = form
  const name = useWatch({ control, name: "name" })
  const replaceProducts = useWatch({ control, name: "replaceProducts" })
  const productIds = useWatch({ control, name: "productIds" })
  const options = parentOptions(categories, category?.categoryId ?? null)
  const childCount = category
    ? categories.filter((item) => item.parentId === category.categoryId).length
    : 0

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getCatalogCategoriesListQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getProductsListQueryKey(storeId),
      }),
    ])
  }
  const onError = (error: unknown) => {
    const info = notifyError(error, t("saveError"), tc("unavailable"))
    for (const [field, message] of Object.entries(info.fields))
      form.setError(field.replace(/^body\./, "") as Path<CategoryFormValues>, {
        message,
      })
  }

  const create = useCatalogCategoriesCreate({
    mutation: {
      onSuccess: async (created) => {
        toast.success(t("created"))
        await refresh()
        onSaved(created.categoryId)
      },
      onError,
    },
  })
  const update = useCatalogCategoriesUpdate({
    mutation: {
      onSuccess: async (updated) => {
        toast.success(t("updated"))
        await refresh()
        form.reset(categoryToFormValues(updated))
      },
      onError,
    },
  })
  const remove = useCatalogCategoriesRemove({
    mutation: {
      onSuccess: async () => {
        toast.success(t("deleted"))
        setConfirming(false)
        await refresh()
        onDeleted()
      },
      onError: (error) =>
        notifyError(error, t("deleteError"), tc("unavailable")),
    },
  })
  const pending = create.isPending || update.isPending

  const submit = handleSubmit((values) => {
    if (category)
      update.mutate({
        storeId,
        categoryId: category.categoryId,
        data: toCategoryUpdate(values),
      })
    else create.mutate({ storeId, data: toCategoryInput(values) })
  })

  return (
    <Card title={category ? t("editTitle") : t("createTitle")}>
      <form
        noValidate
        onSubmit={submit}
        className="space-y-4"
        aria-busy={pending}
      >
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="category-name" className={ui.label}>
              {t("name")} <span className="text-[#b42318]">*</span>
            </label>
            <div className="relative">
              <input
                id="category-name"
                className={cn(ui.input, "pr-16")}
                maxLength={CATEGORY_NAME_MAX}
                aria-invalid={!!errors.name}
                aria-describedby="category-name-hint"
                {...register("name")}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[#6b6863]">
                {name.length}/{CATEGORY_NAME_MAX}
              </span>
            </div>
            <p id="category-name-hint" className="text-xs text-[#6b6863]">
              {t("nameHint")}
            </p>
            <FieldError message={errors.name?.message} />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="category-parent" className={ui.label}>
              {t("parent")}
            </label>
            <Controller
              control={control}
              name="parentId"
              render={({ field }) => (
                <AnhaSelect
                  id="category-parent"
                  className={ui.input}
                  disabled={childCount > 0}
                  value={field.value}
                  onValueChange={field.onChange}
                  aria-invalid={!!errors.parentId}
                  options={[
                    { value: "", label: t("noParent") },
                    ...options.map((option) => ({
                      value: option.categoryId,
                      label: option.name,
                    })),
                  ]}
                />
              )}
            />
            <p className="text-xs text-[#6b6863]">
              {childCount > 0 ? t("parentLocked") : t("parentHint")}
            </p>
            <FieldError message={errors.parentId?.message} />
          </div>

          <div className="space-y-2">
            <p className={ui.label}>{t("products")}</p>
            {category && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[#247456]"
                  {...register("replaceProducts")}
                />
                <span>
                  {t("replaceProducts")}
                  <span className="block text-xs text-[#6b6863]">
                    {t("replaceProductsHint", { count: category.productCount })}
                  </span>
                </span>
              </label>
            )}
            {replaceProducts && (
              <Controller
                control={control}
                name="productIds"
                render={({ field }) => (
                  <ProductPicker
                    storeId={storeId}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            )}
            <FieldError message={errors.productIds?.message} />
            <p className="text-xs text-[#6b6863]">
              {replaceProducts
                ? t("selectedCount", { count: productIds.length })
                : t("keepProducts")}{" "}
              · {t("deleteKeepsProducts")}
            </p>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {category ? (
            <button
              type="button"
              className={ui.danger}
              disabled={pending || remove.isPending}
              onClick={() => setConfirming(true)}
            >
              {t("delete")}
            </button>
          ) : (
            <button
              type="button"
              className={ui.outline}
              onClick={onCancel}
              disabled={pending}
            >
              {tc("cancel")}
            </button>
          )}
          <button type="submit" className={ui.primary} disabled={pending}>
            {pending && <Spinner />}
            {tc("save")}
          </button>
        </div>
      </form>

      {category && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={(open) => {
            if (!remove.isPending) setConfirming(open)
          }}
          title={t("deleteTitle", { name: category.name })}
          description={
            childCount > 0
              ? t("deleteWithChildren", { count: childCount })
              : t("deleteDescription")
          }
          confirmLabel={t("delete")}
          pending={remove.isPending}
          onConfirm={() =>
            remove.mutate({ storeId, categoryId: category.categoryId })
          }
        />
      )}
    </Card>
  )
}

function ProductPicker({
  storeId,
  value,
  onChange,
}: {
  storeId: string
  value: string[]
  onChange: (value: string[]) => void
}) {
  const t = useTranslations("sellerCatalog.categories")
  const [search, setSearch] = useState("")
  const deferred = useDeferredValue(search.trim())
  const query = useProductsList(
    storeId,
    { limit: 20, ...(deferred ? { search: deferred } : {}) },
    { query: { placeholderData: keepPreviousData } }
  )
  const selected = new Set(value)
  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange([...next])
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#9a948c]"
          aria-hidden
        />
        <input
          type="search"
          value={search}
          maxLength={200}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchProducts")}
          aria-label={t("searchProducts")}
          className={cn(ui.input, "pl-9")}
        />
      </div>
      <div className="max-h-72 overflow-y-auto rounded-lg border border-[#d8ccbe] bg-white">
        {query.isPending ? (
          <p className={cn(ui.muted, "flex items-center gap-2 p-3")}>
            <Spinner />
            {t("loadingProducts")}
          </p>
        ) : query.isError ? (
          <div className="p-2">
            <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
          </div>
        ) : query.data.items.length === 0 ? (
          <p className={cn(ui.muted, "p-3")}>{t("noProducts")}</p>
        ) : (
          <ul className="divide-y divide-[#ddd5cb]">
            {query.data.items.map((product) => (
              <li key={product.productId}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[#fbf8f3]">
                  <input
                    type="checkbox"
                    className="size-4 accent-[#247456]"
                    checked={selected.has(product.productId)}
                    onChange={() => toggle(product.productId)}
                  />
                  <ImagePreview
                    src={null}
                    alt={product.name}
                    className="size-9"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">
                      {product.name}
                    </span>
                    <span className="text-xs text-[#6b6863]">
                      {formatPrice(product.price)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
