"use client"

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Bell } from "lucide-react"
import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"

import { Link } from "@/i18n/navigation"
import {
  displayTimestamp,
  notification,
  notificationPage,
} from "@/lib/shop-account-projections"
import { readShop, writeShop } from "@/lib/shop-preview-contract"

export function BuyerNotifications() {
  const client = useQueryClient()
  const [unread, setUnread] = useState(false)
  const [selected, setSelected] = useState<string>()
  const queue = useInfiniteQuery({
    queryKey: ["buyer-notifications", unread],
    initialPageParam: "" as string,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" })
      if (unread) params.set("read", "false")
      if (pageParam) params.set("cursor", pageParam)
      return readShop(`/notifications?${params}`, notificationPage, signal)
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  })
  const detail = useQuery({
    queryKey: ["buyer-notification", selected],
    queryFn: ({ signal }) =>
      readShop(
        `/notifications/${encodeURIComponent(selected ?? "")}`,
        notification,
        signal
      ),
    enabled: selected !== undefined,
    retry: false,
  })
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["buyer-notifications"] })
  const mark = useMutation({
    mutationFn: (id: string | null) =>
      writeShop(
        id
          ? `/notifications/${encodeURIComponent(id)}/read`
          : "/notifications/read-all",
        "POST"
      ),
    onSuccess: async (_, id) => {
      if (id)
        await client.invalidateQueries({ queryKey: ["buyer-notification", id] })
      await refresh()
    },
  })
  const items = queue.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <section className="anha-shop-width min-h-[480px] space-y-5 py-10">
      <Link href="/" className="text-sm font-semibold text-[#21664e]">
        ‹ Về trang chủ
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          Thông báo
        </h1>
        <button
          disabled={mark.isPending || !queue.data?.pages[0]?.unreadCount}
          className="rounded border border-[#ded3c6] px-3 py-2 text-sm font-semibold text-[#21664e] disabled:opacity-50"
          onClick={() => mark.mutate(null)}
        >
          Đánh dấu tất cả đã đọc
        </button>
      </div>
      <div className="flex gap-4">
        {([false, true] as const).map((value) => (
          <button
            key={String(value)}
            aria-pressed={unread === value}
            className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-[#21664e] aria-pressed:border-[#21664e]"
            onClick={() => setUnread(value)}
          >
            {value ? "Chưa đọc" : "Tất cả"}
          </button>
        ))}
      </div>
      {mark.isError && <p role="alert">{mark.error.message}</p>}
      {queue.isPending && <p role="status">Đang tải thông báo…</p>}
      {queue.isError && (
        <div role="alert" className="flex gap-3">
          <span>{queue.error.message}</span>
          <button className="underline" onClick={() => void queue.refetch()}>
            Thử lại
          </button>
        </div>
      )}
      {queue.isSuccess && !items.length && (
        <p>{unread ? "Bạn đã đọc hết thông báo." : "Bạn chưa có thông báo."}</p>
      )}
      <ul className="divide-y divide-[#ded3c6]">
        {items.map((item) => (
          <li key={item.id}>
            <button
              className="grid w-full grid-cols-[auto_1fr] items-start gap-3 px-2 py-5 text-left hover:bg-[#f1ede7] sm:grid-cols-[auto_1fr_auto]"
              onClick={() => {
                mark.reset()
                setSelected(item.id)
              }}
            >
              <span className="grid size-10 place-items-center rounded-full bg-[#e3eee7] text-[#21664e]">
                <Bell size={17} aria-hidden />
              </span>
              <span>
                <strong className="block text-sm">{item.title}</strong>
                <span className="mt-1 line-clamp-2 text-sm text-[#655f57]">
                  {item.content}
                </span>
              </span>
              <span className="col-start-2 flex items-center gap-2 text-xs text-[#655f57] sm:col-start-auto">
                <time dateTime={item.sentAt}>
                  {displayTimestamp(item.sentAt)}
                </time>
                {!item.read && (
                  <span
                    className="size-2 rounded-full bg-[#21664e]"
                    role="img"
                    aria-label="Chưa đọc"
                  />
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {queue.hasNextPage && (
        <button
          className="anha-shop-more"
          disabled={queue.isFetchingNextPage}
          onClick={() => void queue.fetchNextPage()}
        >
          Xem thêm
        </button>
      )}
      <Dialog
        open={selected !== undefined}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined)
        }}
      >
        <DialogContent className="bg-[#f9f6f2] text-[#252922]">
          <DialogTitle>{detail.data?.title ?? "Thông báo"}</DialogTitle>
          <DialogDescription>
            {detail.data
              ? displayTimestamp(detail.data.sentAt)
              : "Chi tiết thông báo của bạn"}
          </DialogDescription>
          {detail.isPending && <p role="status">Đang tải thông báo…</p>}
          {detail.isError && <p role="alert">{detail.error.message}</p>}
          {detail.data && (
            <p className="text-sm whitespace-pre-wrap">{detail.data.content}</p>
          )}
          {mark.isError && (
            <p role="alert" className="text-sm">
              {mark.error.message}
            </p>
          )}
          {detail.data && !detail.data.read && (
            <button
              disabled={mark.isPending}
              className="justify-self-start font-semibold text-[#21664e]"
              onClick={() => mark.mutate(detail.data.id)}
            >
              Đánh dấu đã đọc
            </button>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
