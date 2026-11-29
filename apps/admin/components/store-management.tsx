"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import {
  storesApproveAdminStore,
  storesLockAdminStore,
  storesRejectAdminStore,
  storesUnlockAdminStore,
  useStoresGetAdminStore,
  useStoresListAdminStores,
} from "@shared/api-client/admin"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"

const tabs = [
  { label: "Tất cả", query: {} },
  { label: "Chờ duyệt", query: { verificationStatus: "ChoDuyet" } },
  {
    label: "Đang hoạt động",
    query: { status: "HoatDong", verificationStatus: "DaXacMinh" },
  },
  { label: "Tạm đóng", query: { status: "TamDong" } },
  { label: "Bị khóa", query: { status: "BiKhoa" } },
] as const

const statusLabels = {
  HoatDong: "Hoạt động",
  TamDong: "Tạm đóng",
  BiKhoa: "Bị khóa",
  ChuaNop: "Chưa nộp",
  ChoDuyet: "Chờ duyệt",
  DaXacMinh: "Đã xác minh",
  TuChoi: "Từ chối",
} as const

type Decision = "approve" | "reject" | "lock" | "unlock"
const actionLabels = {
  approve: "Phê duyệt",
  reject: "Từ chối",
  lock: "Khóa gian hàng",
  unlock: "Mở khóa",
}
const date = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
})

function StoreDetails({
  storeId,
  onClose,
}: {
  storeId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { data, isPending, isError } = useStoresGetAdminStore(storeId)
  const [action, setAction] = useState<Decision>()
  const [reason, setReason] = useState("")
  const mutation = useMutation({
    mutationFn: (decision: Decision) => {
      if (decision === "approve") return storesApproveAdminStore(storeId)
      if (decision === "unlock") return storesUnlockAdminStore(storeId)
      return (
        decision === "lock" ? storesLockAdminStore : storesRejectAdminStore
      )(storeId, { reason: reason.trim() })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["/api/v1/admin/stores"],
      })
      await queryClient.invalidateQueries({
        queryKey: [`/api/v1/admin/stores/${storeId}`],
      })
      onClose()
    },
  })
  const needsReason = action === "lock" || action === "reject"
  const actions: Decision[] =
    data?.verificationStatus === "ChoDuyet"
      ? ["approve", "reject"]
      : data?.status === "BiKhoa"
        ? ["unlock"]
        : ["lock"]

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose()
      }}
    >
      <DialogContent className="bg-[#f9f6f2] text-[#252922]">
        <DialogTitle>{data?.name ?? "Chi tiết gian hàng"}</DialogTitle>
        <DialogDescription>
          {data?.code ?? "Hồ sơ và trạng thái hoạt động của gian hàng"}
        </DialogDescription>
        {isPending && <p role="status">Đang tải hồ sơ…</p>}
        {isError && <p role="alert">Không thể tải hồ sơ gian hàng.</p>}
        {data && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt>Chủ sở hữu</dt>
              <dd>{data.sellerName}</dd>
              <dt>Địa chỉ</dt>
              <dd>{data.address}</dd>
              <dt>Điện thoại</dt>
              <dd>{data.phone}</dd>
              <dt>Trạng thái</dt>
              <dd>
                {statusLabels[data.status]} ·{" "}
                {statusLabels[data.verificationStatus]}
              </dd>
              <dt>Mã số thuế</dt>
              <dd>{data.verification.taxCode ?? "—"}</dd>
              {data.verification.rejectionReason && (
                <>
                  <dt>Lý do từ chối</dt>
                  <dd>{data.verification.rejectionReason}</dd>
                </>
              )}
            </dl>
            {action ? (
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!needsReason || reason.trim()) mutation.mutate(action)
                }}
              >
                {needsReason && (
                  <label className="grid gap-1">
                    Lý do
                    <textarea
                      className="anha-admin-field"
                      required
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                )}
                <div className="flex gap-2">
                  <button
                    className="anha-admin-button"
                    type="submit"
                    disabled={
                      mutation.isPending || (needsReason && !reason.trim())
                    }
                  >
                    Xác nhận {actionLabels[action].toLowerCase()}
                  </button>
                  <button
                    className="anha-admin-button"
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => {
                      mutation.reset()
                      setAction(undefined)
                    }}
                  >
                    Quay lại
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                {actions.map((item) => (
                  <button
                    key={item}
                    className="anha-admin-button"
                    onClick={() => setAction(item)}
                  >
                    {actionLabels[item]}
                  </button>
                ))}
              </div>
            )}
            {mutation.isError && (
              <p role="alert">
                Thao tác chưa được thực hiện. Kiểm tra quyền và trạng thái hồ
                sơ.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function StoreManagement() {
  const [tab, setTab] = useState(0)
  const [input, setInput] = useState("")
  const [search, setSearch] = useState("")
  const [cursors, setCursors] = useState<string[]>([])
  const [storeId, setStoreId] = useState<string>()
  const { data, isPending, isError, refetch } = useStoresListAdminStores({
    limit: 7,
    ...tabs[tab]?.query,
    search: search || undefined,
    cursor: cursors.at(-1),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    setSearch(input.trim())
    setCursors([])
  }

  return (
    <section className="space-y-5">
      <div>
        <h1>Quản lý gian hàng</h1>
        <p className="anha-admin-muted mt-2 text-sm">
          Duyệt hồ sơ đăng ký, giám sát và khóa/mở khóa gian hàng trên sàn
        </p>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Lọc trạng thái">
        {tabs.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            className="anha-admin-button"
            aria-pressed={tab === index}
            onClick={() => {
              setTab(index)
              setCursors([])
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form role="search" className="flex flex-wrap gap-2" onSubmit={submit}>
        <input
          aria-label="Tìm gian hàng"
          className="anha-admin-field min-w-48 flex-1"
          placeholder="Tìm theo tên gian hàng, mã shop hoặc chủ sở hữu"
          value={input}
          maxLength={100}
          onChange={(event) => setInput(event.target.value)}
        />
        <button className="anha-admin-button" type="submit">
          Tìm kiếm
        </button>
      </form>
      {isPending && <p role="status">Đang tải gian hàng…</p>}
      {isError && (
        <div
          role="alert"
          className="anha-admin-panel flex flex-wrap items-center gap-4 p-4"
        >
          <span>Không tải được danh sách gian hàng.</span>
          <button className="anha-admin-button" onClick={() => void refetch()}>
            Thử lại
          </button>
        </div>
      )}
      {data && (
        <>
          <div className="anha-admin-panel overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-sm">
              <thead className="bg-[#f0ece6] text-xs text-[#61594f] uppercase">
                <tr>
                  {[
                    "Gian hàng",
                    "Chủ sở hữu",
                    "Khu vực",
                    "Ngày tạo",
                    "Trạng thái",
                    "Thao tác",
                  ].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-4 py-3 font-semibold"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((store) => {
                  const status =
                    store.verificationStatus === "ChoDuyet"
                      ? store.verificationStatus
                      : store.status
                  const color =
                    status === "ChoDuyet"
                      ? "bg-[#f9eed8] text-[#795000]"
                      : status === "BiKhoa"
                        ? "bg-[#fae5e2] text-[#9e211b]"
                        : "bg-[#deebe3] text-[#225a43]"
                  return (
                    <tr
                      key={store.storeId}
                      className="border-t border-[#e6dbce]"
                    >
                      <td className="px-4 py-4">
                        <div className="font-semibold">{store.name}</div>
                        <small className="anha-admin-muted">
                          {store.code ?? "Chờ cấp mã"}
                        </small>
                      </td>
                      <td className="px-4 py-4">{store.sellerName}</td>
                      <td className="px-4 py-4">{store.province}</td>
                      <td className="px-4 py-4">
                        {date.format(new Date(store.createdAt))}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`rounded px-2 py-1 text-xs font-medium ${color}`}
                        >
                          {statusLabels[status]}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <button
                          className="font-semibold text-[#21664e] hover:underline"
                          onClick={() => setStoreId(store.storeId)}
                        >
                          {status === "ChoDuyet" ? "Xét duyệt" : "Chi tiết"}
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {!data.items.length && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center">
                      Không có gian hàng phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-4 text-sm">
            <p className="anha-admin-muted">
              Trang {cursors.length + 1} · {data.total} gian hàng
            </p>
            <div className="flex gap-2">
              <button
                className="anha-admin-button"
                disabled={!cursors.length}
                onClick={() => setCursors((previous) => previous.slice(0, -1))}
              >
                Trang trước
              </button>
              <button
                className="anha-admin-button"
                disabled={!data.nextCursor}
                onClick={() => {
                  const cursor = data.nextCursor
                  if (cursor) setCursors((previous) => [...previous, cursor])
                }}
              >
                Trang sau
              </button>
            </div>
          </div>
        </>
      )}
      {storeId && (
        <StoreDetails
          key={storeId}
          storeId={storeId}
          onClose={() => setStoreId(undefined)}
        />
      )}
    </section>
  )
}
