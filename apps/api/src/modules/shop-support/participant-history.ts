// Bản chiếu lịch sử hồ sơ cho bên tham gia (R-05): không có ID nhân viên hay ghi chú nội bộ.

type ParticipantAction =
  | "Tao"
  | "BoSung"
  | "YeuCauBoSung"
  | "PhanCong"
  | "KetLuan"
  | "Dong"

export type ParticipantHistoryItem = {
  action: ParticipantAction
  note: string | null
  createdAt: string
}

const OUTCOMES = [
  "ChapNhan",
  "TuChoi",
  "ViPham",
  "KhongViPham",
  "NguoiMuaThang",
  "NguoiBanThang",
] as const
export type Outcome = (typeof OUTCOMES)[number]

export function isOutcome(value: string | null): value is Outcome {
  return value !== null && (OUTCOMES as readonly string[]).includes(value)
}

type EvidenceRow = {
  benGui: string
  nguon: string
  ghiChu: string | null
  thoiGianGui: Date
}
type StaffRow = { hanhDong: string; ghiChu: string | null; thoiGian: Date }

/**
 * Lịch sử của bên tham gia gồm: mục tạo hồ sơ, các lần bổ sung (từ BangChungHoSo
 * vì LichSuXuLy bắt buộc idNhanVien) và thao tác của sàn. Kết luận (giá trị outcome
 * Admin ghi vào hanhDong) chiếu thành KetLuan kèm lý do công khai; ghi chú phân
 * công/đóng không công khai nên trả null; hành động không nhận diện được bị bỏ.
 */
export function participantHistory(
  createdAt: Date,
  evidence: EvidenceRow[],
  staff: StaffRow[]
): ParticipantHistoryItem[] {
  const items: { at: Date; item: ParticipantHistoryItem }[] = [
    { at: createdAt, item: { action: "Tao", note: null, createdAt: "" } },
  ]
  for (const row of evidence) {
    if (row.nguon !== "BoSung") continue
    items.push({
      at: row.thoiGianGui,
      item:
        row.benGui === "NhanVien"
          ? { action: "YeuCauBoSung", note: row.ghiChu, createdAt: "" }
          : { action: "BoSung", note: null, createdAt: "" },
    })
  }
  for (const row of staff) {
    let item: ParticipantHistoryItem | null = null
    if (isOutcome(row.hanhDong) || row.hanhDong === "KetLuan")
      item = { action: "KetLuan", note: row.ghiChu, createdAt: "" }
    else if (row.hanhDong === "YeuCauBoSung")
      item = { action: "YeuCauBoSung", note: row.ghiChu, createdAt: "" }
    else if (row.hanhDong === "PhanCong" || row.hanhDong === "Dong")
      item = { action: row.hanhDong, note: null, createdAt: "" }
    if (item) items.push({ at: row.thoiGian, item })
  }
  return items
    .map((entry, index) => ({ ...entry, index }))
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.index - b.index)
    .map(({ at, item }) => ({ ...item, createdAt: at.toISOString() }))
}

/** Tổng URL bằng chứng sau khi thêm không vượt 6 cho cả hồ sơ (R-19, R-24). */
const MAX_CASE_EVIDENCE_URLS = 6
export function exceedsEvidenceLimit(existing: number, added: number) {
  return existing + added > MAX_CASE_EVIDENCE_URLS
}
