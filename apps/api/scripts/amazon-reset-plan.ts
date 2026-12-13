// Quyết định của script reset dữ liệu demo Amazon (reset-amazon.ts), tách riêng
// để kiểm thử không cần database.

export const RESET_CONFIRM_VALUE = "delete-amazon-data"

export type ResetMode = {
  /** Đã xác nhận xóa thật bằng AMAZON_RESET_CONFIRM. */
  confirmed: boolean
  /** Cho phép xử lý dữ liệu thật (native) tham chiếu dữ liệu Amazon. */
  allowNativeRefs: boolean
}

/** Số dòng theo nhãn bảng/nhóm, ví dụ { "SanPham": 1000 }. */
export type ResetCounts = Record<string, number>

export type ResetPlan = {
  /** Dữ liệu Amazon sẽ bị xóa. */
  deletions: ResetCounts
  /**
   * Dữ liệu thật tham chiếu dữ liệu Amazon nhưng xử lý được khi cho phép
   * (giỏ hàng, lượt xem, báo cáo, liên kết video/live, cửa hàng seed bị giữ lại).
   */
  native: ResetCounts
  /**
   * Dữ liệu thật không bao giờ tự xóa (đơn hàng, đánh giá, ví, hoàn hàng…);
   * còn thì luôn từ chối.
   */
  blocking: ResetCounts
}

// Đọc biến môi trường của script; giá trị xác nhận sai thì báo lỗi thay vì âm
// thầm chạy thử, để không nhầm là đã xóa.
export function parseResetEnv(env: Record<string, string | undefined>) {
  const confirm = env.AMAZON_RESET_CONFIRM?.trim()
  if (confirm && confirm !== RESET_CONFIRM_VALUE)
    throw new Error(
      `AMAZON_RESET_CONFIRM phải là "${RESET_CONFIRM_VALUE}" để xóa thật; để trống để chạy thử`
    )
  const allow = env.AMAZON_RESET_ALLOW_NATIVE_REFS?.trim()
  if (allow && allow !== "true" && allow !== "false")
    throw new Error("AMAZON_RESET_ALLOW_NATIVE_REFS chỉ nhận true hoặc false")
  return {
    confirmed: confirm === RESET_CONFIRM_VALUE,
    allowNativeRefs: allow === "true",
  } satisfies ResetMode
}

/** Các mục có số dòng lớn hơn 0, giữ thứ tự khai báo. */
export function nonZero(counts: ResetCounts) {
  return Object.entries(counts).filter(([, count]) => count > 0)
}

// Từ chối khi còn dữ liệu chặn, hoặc còn dữ liệu thật tham chiếu mà chưa cho
// phép; ngoài ra xóa thật chỉ khi đã xác nhận, còn lại là chạy thử.
export function decideReset(plan: ResetPlan, mode: ResetMode) {
  const reasons: string[] = []
  for (const [label, count] of nonZero(plan.blocking))
    reasons.push(`${label}: ${count} dòng dữ liệu thật không được tự xóa`)
  if (!mode.allowNativeRefs)
    for (const [label, count] of nonZero(plan.native))
      reasons.push(
        `${label}: ${count} dòng dữ liệu thật (đặt AMAZON_RESET_ALLOW_NATIVE_REFS=true để xử lý)`
      )
  const action: "refuse" | "delete" | "dry-run" = reasons.length
    ? "refuse"
    : mode.confirmed
      ? "delete"
      : "dry-run"
  return { action, reasons }
}
