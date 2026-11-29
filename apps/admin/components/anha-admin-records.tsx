"use client"

import {
  useAccountsListAdminAccounts,
  useCasesListAdminCases,
  useCaseHistoryListCaseHistory,
  useHomepageGetHomepage,
  homepagePreviewHomepage,
  homepagePublishHomepage,
  notificationsGetNotification,
  notificationsMarkAllRead,
  useNotificationsListNotifications,
} from "@shared/api-client/admin"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"
import { AccountDetails, CaseDetails } from "./anha-record-details"

function RecordScreen({
  title,
  description,
  result,
  headings,
  rows,
  children,
}: {
  title: string
  description?: string
  result: { isPending: boolean; isError: boolean }
  headings: string[]
  rows: { id: string; cells: ReactNode[] }[]
  children?: ReactNode
}) {
  return (
    <section className="space-y-5">
      <div>
        <h1>{title}</h1>
        {description && (
          <p className="anha-admin-muted mt-2 text-sm">{description}</p>
        )}
      </div>
      {children}
      {result.isPending && <p role="status">Đang tải dữ liệu…</p>}
      {result.isError && (
        <p role="alert">Không tải được dữ liệu. Kiểm tra quyền hoặc thử lại.</p>
      )}
      {!result.isPending && !result.isError && (
        <div className="anha-admin-panel overflow-x-auto">
          <table className="w-full min-w-[500px] text-left text-sm">
            <thead className="bg-[#f1ede7]">
              {
                <tr>
                  {headings.map((label) => (
                    <th key={label} scope="col" className="px-4 py-3">
                      {label}
                    </th>
                  ))}
                </tr>
              }
            </thead>
            <tbody>
              {rows.map(({ id, cells }) => (
                <tr key={id} className="border-t border-[#e6dbce]">
                  {cells.map((cell, index) => (
                    <td key={headings[index]} className="px-4 py-3">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={headings.length} className="p-5">
                    Chưa có dữ liệu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function AccountsScreen() {
  const [search, setSearch] = useState("")
  const [accountId, setAccountId] = useState<string>()
  const [role, setRole] = useState<"NguoiMua" | "NguoiBan" | "NhanVien">(
    "NguoiMua"
  )
  const result = useAccountsListAdminAccounts({
    limit: 20,
    role,
    search: search || undefined,
  })
  return (
    <RecordScreen
      title="Quản lý tài khoản"
      result={result}
      headings={["Tài khoản", "Email", "Vai trò", "Trạng thái"]}
      rows={
        result.data?.items.map((account) => ({
          id: account.accountId,
          cells: [
            <button
              key={account.accountId}
              className="text-left font-semibold text-[#21664e] hover:underline"
              onClick={() => setAccountId(account.accountId)}
            >
              {account.name}
            </button>,
            account.email,
            {
              NguoiMua: "Người mua",
              NguoiBan: "Người bán",
              NhanVien: "Nhân viên sàn",
            }[account.role],
            account.status === "BiKhoa" ? "Bị khóa" : "Hoạt động",
          ],
        })) ?? []
      }
    >
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["NguoiMua", "Người mua"],
            ["NguoiBan", "Người bán"],
            ["NhanVien", "Nhân viên sàn"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className="anha-admin-button"
            aria-pressed={role === id}
            onClick={() => setRole(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          setSearch(
            String(new FormData(event.currentTarget).get("search") ?? "").trim()
          )
        }}
      >
        <input
          className="anha-admin-field max-w-full"
          name="search"
          aria-label="Tìm tài khoản"
          placeholder="Tên, email hoặc số điện thoại"
          maxLength={100}
        />
        <button className="anha-admin-button">Tìm kiếm</button>
      </form>
      {accountId && (
        <AccountDetails
          key={accountId}
          accountId={accountId}
          close={() => setAccountId(undefined)}
        />
      )}
    </RecordScreen>
  )
}

export function CasesScreen() {
  const [selected, setSelected] = useState<string>()
  const [kind, setKind] = useState<"complaint" | "report" | "dispute">()
  const result = useCasesListAdminCases({ limit: 20, kind })
  return (
    <RecordScreen
      title="Khiếu nại và tranh chấp"
      result={result}
      headings={["Mã hồ sơ", "Người gửi", "Trạng thái", "Đơn hàng"]}
      rows={
        result.data?.items.map((item) => ({
          id: item.caseId,
          cells: [
            <button
              key={item.caseId}
              className="text-left font-semibold text-[#21664e] hover:underline"
              onClick={() => setSelected(item.caseId)}
            >
              {item.caseId}
            </button>,
            item.requesterName,
            item.status,
            item.orderId ?? "—",
          ],
        })) ?? []
      }
    >
      <div className="flex flex-wrap gap-2">
        {(
          [
            [undefined, "Tất cả"],
            ["complaint", "Khiếu nại"],
            ["report", "Báo cáo vi phạm"],
            ["dispute", "Tranh chấp hoàn hàng"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={label}
            className="anha-admin-button"
            aria-pressed={kind === id}
            onClick={() => setKind(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {selected && (
        <CaseDetails
          key={selected}
          caseId={selected}
          close={() => setSelected(undefined)}
        />
      )}
    </RecordScreen>
  )
}

export function HistoryScreen() {
  const [caseId, setCaseId] = useState("")
  const query = useCaseHistoryListCaseHistory(
    { caseId },
    { query: { enabled: Boolean(caseId) } }
  )
  return (
    <RecordScreen
      title="Lịch sử xử lý"
      description="Tra cứu lịch sử theo mã hồ sơ."
      result={caseId ? query : { isPending: false, isError: false }}
      headings={["Hành động", "Người xử lý", "Lý do", "Thời điểm"]}
      rows={
        query.data?.items.map((event) => ({
          id: event.historyId,
          cells: [
            event.action,
            event.actorId,
            event.reason ?? "—",
            new Date(event.createdAt).toLocaleString("vi-VN"),
          ],
        })) ?? []
      }
    >
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          setCaseId(
            String(new FormData(event.currentTarget).get("caseId") ?? "").trim()
          )
        }}
      >
        <input
          className="anha-admin-field"
          name="caseId"
          placeholder="Mã hồ sơ"
          required
          aria-label="Mã hồ sơ"
        />
        <button className="anha-admin-button">Tra cứu</button>
      </form>
    </RecordScreen>
  )
}

export function HomepageScreen() {
  const result = useHomepageGetHomepage()
  const client = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const preview = useMutation({ mutationFn: () => homepagePreviewHomepage() })
  const publish = useMutation({
    mutationFn: (version: number) => homepagePublishHomepage({ version }),
    onSuccess: async () => {
      setConfirm(false)
      await client.invalidateQueries({ queryKey: ["/api/v1/admin/homepage"] })
    },
  })
  const config = result.data
  return (
    <RecordScreen
      title="Cấu hình trang chủ"
      result={result}
      headings={["Thành phần", "Tiêu đề", "Lịch hiển thị", "Trạng thái"]}
      rows={
        config?.draft.items.map((item) => ({
          id: item.itemId,
          cells: [
            {
              banner: "Banner",
              ad: "Quảng cáo",
              "category-section": "Danh mục nổi bật",
            }[item.kind],
            item.title,
            [item.startsAt, item.endsAt]
              .map((date) =>
                date ? new Date(date).toLocaleDateString("vi-VN") : "—"
              )
              .join(" đến "),
            item.enabled ? "Bật" : "Tắt",
          ],
        })) ?? []
      }
    >
      {config && (
        <div className="anha-admin-panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p>
            Nháp {config.version} ·{" "}
            {config.publishedVersion === null
              ? "Chưa xuất bản"
              : `Bản công khai ${config.publishedVersion}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="anha-admin-button"
              disabled={preview.isPending}
              onClick={() => preview.mutate()}
            >
              Xem trước
            </button>
            <button
              className="anha-admin-button"
              disabled={publish.isPending}
              onClick={() =>
                confirm ? publish.mutate(config.version) : setConfirm(true)
              }
            >
              {confirm ? "Xác nhận xuất bản" : "Xuất bản"}
            </button>
            {confirm && (
              <button
                className="anha-admin-button"
                disabled={publish.isPending}
                onClick={() => setConfirm(false)}
              >
                Hủy
              </button>
            )}
          </div>
        </div>
      )}
      {preview.data && (
        <section className="anha-admin-panel space-y-2 p-4">
          <h2 className="font-semibold">Xem trước thành phần đang hiệu lực</h2>
          <ul className="list-inside list-disc text-sm">
            {preview.data.items.map((item) => (
              <li key={item.itemId}>{item.title}</li>
            ))}
          </ul>
          {preview.data.items.length === 0 && (
            <p className="text-sm">Chưa có thành phần hiển thị.</p>
          )}
        </section>
      )}
      {(preview.isError || publish.isError) && (
        <p role="alert">
          Không thể thực hiện. Kiểm tra quyền và tải lại phiên bản mới.
        </p>
      )}
    </RecordScreen>
  )
}

export function NotificationsScreen() {
  const queryClient = useQueryClient()
  const [unread, setUnread] = useState(false)
  const result = useNotificationsListNotifications({
    limit: 20,
    read: unread ? false : undefined,
  })
  const update = () =>
    queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/notifications"] })
  const detail = useMutation({
    mutationFn: (id: string) => notificationsGetNotification(id),
    onSuccess: update,
  })
  const markAll = useMutation({
    mutationFn: () => notificationsMarkAllRead(),
    onSuccess: update,
  })
  return (
    <RecordScreen
      title="Thông báo"
      result={result}
      headings={["Nội dung", "Thời điểm", "Trạng thái"]}
      rows={
        result.data?.items.map((item) => ({
          id: item.id,
          cells: [
            <button
              key={item.id}
              className="text-left font-medium text-[#21664e] hover:underline"
              onClick={() => detail.mutate(item.id)}
            >
              {item.title}
            </button>,
            new Date(item.sentAt).toLocaleString("vi-VN"),
            item.read ? "Đã đọc" : "Chưa đọc",
          ],
        })) ?? []
      }
    >
      <div className="flex flex-wrap gap-2">
        <button
          className="anha-admin-button"
          aria-pressed={!unread}
          onClick={() => setUnread(false)}
        >
          Tất cả
        </button>
        <button
          className="anha-admin-button"
          aria-pressed={unread}
          onClick={() => setUnread(true)}
        >
          Chưa đọc ({result.data?.unreadCount ?? "—"})
        </button>
        <button
          className="anha-admin-button"
          disabled={markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          Đánh dấu tất cả đã đọc
        </button>
      </div>
      {detail.data && (
        <article className="anha-admin-panel p-4">
          <h2 className="font-semibold">{detail.data.title}</h2>
          <p className="mt-2 whitespace-pre-wrap">{detail.data.content}</p>
        </article>
      )}
      {(detail.isError || markAll.isError) && (
        <p role="alert">Không thể cập nhật thông báo.</p>
      )}
    </RecordScreen>
  )
}
