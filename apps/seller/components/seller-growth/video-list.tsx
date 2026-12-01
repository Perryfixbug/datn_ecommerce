"use client"

import {
  getSellerMarketingAnalyticsGetMarketingQueryKey,
  getSellerShortVideosListQueryKey,
  useSellerShortVideosList,
  useSellerShortVideosRemove,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { Clapperboard, Pencil, Plus, Search, Trash2 } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import { sellerHref } from "../seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "../seller/seller-query-state"
import {
  SellerCard,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import {
  currentCursor,
  popCursor,
  pushCursor,
  type ShortVideo,
} from "./growth-helpers"
import {
  CardLoading,
  ConfirmDialog,
  CursorPager,
  EmptyState,
  StoreGate,
} from "./growth-ui"

const PAGE_SIZE = 12

export function SellerVideoList() {
  const t = useTranslations("sellerGrowth.videos")
  return (
    <StoreGate title={t("title")}>
      {(store) => <VideoListContent storeId={store.storeId} />}
    </StoreGate>
  )
}

/** Xóa cứng video (R-23) có xác nhận; dùng chung cho danh sách và trang sửa. */
export function useRemoveVideo(storeId: string, onDone?: () => void) {
  const t = useTranslations("sellerGrowth.videos")
  const queryClient = useQueryClient()
  const mutationError = useSellerMutationErrorMessage()
  return useSellerShortVideosRemove({
    mutation: {
      onSuccess: async () => {
        toast.success(t("deleted"))
        onDone?.()
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getSellerShortVideosListQueryKey(storeId),
          }),
          queryClient.invalidateQueries({
            queryKey: getSellerMarketingAnalyticsGetMarketingQueryKey(storeId),
          }),
        ])
      },
      onError: (error) => toast.error(mutationError(error, t("deleteFailed"))),
    },
  })
}

function VideoListContent({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.videos")
  const format = useFormatter()
  const [searchDraft, setSearchDraft] = useState("")
  const [search, setSearch] = useState("")
  const [stack, setStack] = useState<string[]>([])
  const [pendingDelete, setPendingDelete] = useState<ShortVideo | null>(null)
  const cursor = currentCursor(stack)
  const query = useSellerShortVideosList(
    storeId,
    {
      limit: PAGE_SIZE,
      ...(search ? { search } : {}),
      ...(cursor ? { cursor } : {}),
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const remove = useRemoveVideo(storeId, () => {
    setPendingDelete(null)
    setStack([])
  })
  const items = query.data?.items

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("title")}
        description={t("description")}
        actions={
          <Link
            href={sellerHref("/videos/new", storeId)}
            className={sellerButton.primary}
          >
            <Plus size={16} aria-hidden />
            {t("create")}
          </Link>
        }
      />
      <SellerCard
        title={t("listTitle")}
        description={
          query.data ? t("total", { count: query.data.total }) : undefined
        }
        action={
          <form
            role="search"
            className="relative w-full sm:w-64"
            onSubmit={(event) => {
              event.preventDefault()
              setSearch(searchDraft.trim())
              setStack([])
            }}
          >
            <Search
              size={16}
              aria-hidden
              className="absolute top-1/2 left-3 -translate-y-1/2 text-[#9a948c]"
            />
            <input
              type="search"
              value={searchDraft}
              maxLength={150}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              className={cn(sellerField.input, "h-10 pl-9")}
            />
          </form>
        }
      >
        {query.isPending && <CardLoading rows={2} />}
        {query.isError && (
          <SellerQueryError
            error={query.error}
            onRetry={() => query.refetch()}
          />
        )}
        {items && items.length === 0 && (
          <EmptyState>{search ? t("noMatch") : t("empty")}</EmptyState>
        )}
        {items && items.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((video) => (
              <li
                key={video.videoId}
                className="flex flex-col overflow-hidden rounded-lg bg-[#fbf8f3]"
              >
                <div className="relative aspect-[9/12] bg-[#e9e1d6]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa từ URL người bán nhập. */}
                  <img
                    src={video.coverImageUrl}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">
                    <Clapperboard size={12} aria-hidden />
                    {t("productCount", { count: video.products.length })}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h3 className="line-clamp-2 font-semibold">{video.title}</h3>
                  {video.caption && (
                    <p className="line-clamp-2 text-sm text-[#6b6863]">
                      {video.caption}
                    </p>
                  )}
                  <p className="text-xs text-[#6b6863]">
                    {t("postedAt", {
                      date: format.dateTime(new Date(video.createdAt), {
                        dateStyle: "medium",
                      }),
                    })}
                  </p>
                  <div className="mt-auto flex gap-2 pt-2">
                    <Link
                      href={sellerHref(`/videos/${video.videoId}`, storeId)}
                      className={sellerButton.small}
                    >
                      <Pencil size={14} aria-hidden />
                      {t("edit")}
                    </Link>
                    <button
                      type="button"
                      className={cn(sellerButton.small, "text-[#b42318]")}
                      onClick={() => setPendingDelete(video)}
                    >
                      <Trash2 size={14} aria-hidden />
                      {t("delete")}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <CursorPager
          hasPrevious={stack.length > 0}
          nextCursor={query.data?.nextCursor}
          busy={query.isFetching}
          onPrevious={() => setStack(popCursor)}
          onNext={(next) => setStack((prev) => pushCursor(prev, next))}
        />
      </SellerCard>
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t("confirmDeleteTitle")}
        description={t("confirmDeleteBody", {
          title: pendingDelete?.title ?? "",
        })}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        onConfirm={() =>
          pendingDelete &&
          remove.mutate({ storeId, videoId: pendingDelete.videoId })
        }
      />
    </section>
  )
}
