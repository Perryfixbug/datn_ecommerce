/** Dữ liệu tạo ví mới: ghi rõ giá trị mặc định để không phụ thuộc default của DB. */
export function newWallet(userId: bigint, at: Date) {
  return {
    idNguoiDung: userId,
    soDu: "0",
    trangThai: "HoatDong",
    soLanNhapSaiPin: 0,
    version: 0,
    createdAt: at,
    updatedAt: at,
  }
}
