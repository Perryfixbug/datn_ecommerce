"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import {
  accountsLockAdminAccount,
  accountsUnlockAdminAccount,
  casesResolveAdminCase,
  reportsResolveAdminReport,
  returnDisputesDecideReturnDispute,
  useAccountsGetAdminAccount,
  useCasesGetAdminCase,
} from "@shared/api-client/admin"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"

export function AccountDetails({
  accountId,
  close,
}: {
  accountId: string
  close: () => void
}) {
  const client = useQueryClient()
  const result = useAccountsGetAdminAccount(accountId)
  const [reason, setReason] = useState("")
  const account = result.data
  const lock = account?.status !== "BiKhoa"
  const decision = useMutation({
    mutationFn: () =>
      (lock ? accountsLockAdminAccount : accountsUnlockAdminAccount)(
        accountId,
        { reason: reason.trim() }
      ),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["/api/v1/admin/accounts"] })
      await client.invalidateQueries({
        queryKey: [`/api/v1/admin/accounts/${accountId}`],
      })
      setReason("")
    },
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !decision.isPending) close()
      }}
    >
      <DialogContent className="bg-[#f9f6f2] text-[#252922]">
        <DialogTitle>{account?.name ?? "Chi tiết tài khoản"}</DialogTitle>
        <DialogDescription>Thông tin và trạng thái tài khoản</DialogDescription>
        {result.isPending && <p role="status">Đang tải…</p>}
        {result.isError && <p role="alert">Không tải được tài khoản.</p>}
        {account && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt>Email</dt>
              <dd>{account.email}</dd>
              <dt>Điện thoại</dt>
              <dd>{account.phone}</dd>
              <dt>Trạng thái</dt>
              <dd>{lock ? "Hoạt động" : "Bị khóa"}</dd>
            </dl>
            {account.role !== "NhanVien" && (
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (reason.trim()) decision.mutate()
                }}
              >
                <label className="grid gap-1">
                  Lý do
                  <textarea
                    className="anha-admin-field"
                    required
                    maxLength={500}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
                <button
                  className="anha-admin-button justify-self-end"
                  disabled={!reason.trim() || decision.isPending}
                >
                  {lock ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                </button>
              </form>
            )}
            {decision.isError && (
              <p role="alert">
                Không thể đổi trạng thái. Kiểm tra quyền hoặc thử lại.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function CaseDetails({
  caseId,
  close,
}: {
  caseId: string
  close: () => void
}) {
  const client = useQueryClient()
  const result = useCasesGetAdminCase(caseId)
  const record = result.data
  const [positive, setPositive] = useState(true)
  const [reason, setReason] = useState("")
  const resolve = useMutation({
    mutationFn: (): Promise<unknown> => {
      const explanation = reason.trim()
      if (record?.kind === "report")
        return reportsResolveAdminReport(caseId.slice("report:".length), {
          outcome: positive ? "ViPham" : "KhongViPham",
          reason: explanation,
        })
      if (record?.kind === "dispute")
        return returnDisputesDecideReturnDispute(caseId, {
          outcome: positive ? "NguoiMuaThang" : "NguoiBanThang",
          reason: explanation,
        })
      return casesResolveAdminCase(caseId, {
        outcome: positive ? "ChapNhan" : "TuChoi",
        reason: explanation,
      })
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["/api/v1/admin/cases"] })
      await client.invalidateQueries({
        queryKey: [`/api/v1/admin/cases/${caseId}`],
      })
    },
  })
  const labels =
    record?.kind === "report"
      ? ["Vi phạm", "Không vi phạm"]
      : record?.kind === "dispute"
        ? ["Người mua thắng", "Người bán thắng"]
        : ["Chấp nhận", "Từ chối"]

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !resolve.isPending) close()
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto bg-[#f9f6f2] text-[#252922]">
        <DialogTitle>{caseId}</DialogTitle>
        <DialogDescription>Chi tiết hồ sơ và kết quả xử lý</DialogDescription>
        {result.isPending && <p role="status">Đang tải hồ sơ…</p>}
        {result.isError && <p role="alert">Không tải được hồ sơ.</p>}
        {record && (
          <div className="space-y-4 text-sm">
            <p>
              <strong>Người gửi:</strong> {record.requesterName}
            </p>
            <p className="whitespace-pre-wrap">{record.content}</p>
            {record.evidence && (
              <p className="break-all">
                <strong>Bằng chứng:</strong> {record.evidence}
              </p>
            )}
            {record.outcome && (
              <p>
                <strong>Kết quả:</strong> {record.outcome} · {record.reason}
              </p>
            )}
            {record.status === "ChoXuLy" &&
              (record.kind !== "report" || record.productId) && (
                <form
                  className="grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (reason.trim()) resolve.mutate()
                  }}
                >
                  <label className="grid gap-1">
                    Kết luận
                    <select
                      className="anha-admin-field"
                      value={positive ? "yes" : "no"}
                      onChange={(event) =>
                        setPositive(event.target.value === "yes")
                      }
                    >
                      <option value="yes">{labels[0]}</option>
                      <option value="no">{labels[1]}</option>
                    </select>
                  </label>
                  <label className="grid gap-1">
                    Căn cứ
                    <textarea
                      className="anha-admin-field"
                      required
                      maxLength={1000}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  <button
                    className="anha-admin-button justify-self-end"
                    disabled={!reason.trim() || resolve.isPending}
                  >
                    Gửi kết quả
                  </button>
                </form>
              )}
            {resolve.isError && (
              <p role="alert">
                Không thể ghi kết quả. Kiểm tra quyền và trạng thái hồ sơ.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
