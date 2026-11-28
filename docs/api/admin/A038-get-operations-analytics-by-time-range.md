# A-038 Xem thống kê tài chính

> **ĐÃ LÀM**: backend, TypeSpec/artifact và test HTTP với DB giả lập. Ánh xạ theo [functions.md](../../specs/functions.md) và U18/1.119; giữ tên file để không làm gãy liên kết cũ.

- Method/path: GET /api/v1/admin/analytics/finance.
- Quyền đọc: QuanTriVien và NhanVienVanHanh đang hoạt động, yêu cầu access token.
- Query giống A-037: mặc định từ lúc vận hành đến thời điểm request; period=last7Days lấy 7 × 24 giờ hoặc from/to UTC cùng truyền; khoảng [from, to).
- totalPayments: tổng GiaoDichVi.soTien của ThanhToan/ThanhCong có thoiGianHoanTat trong kỳ. totalRefunds: tổng HoanTien/ThanhCong độc lập; không trừ khỏi thanh toán, không cộng NhanTien/PhiSan để tránh đếm đôi. Bản ghi thành công thiếu thoiGianHoanTat không tính.
- walletBalances.buyers/sellers: tổng ViDienTu.soDu theo vai trò chủ ví ở snapshot hiện tại, không theo kỳ lọc. walletBalances.asOf ghi mốc lấy snapshot UTC; các phép tổng hợp đọc trong transaction RepeatableRead.
- Tiền trả bằng chuỗi VND nguyên; tập rỗng trả "0". HTTP 400 khi query sai, 401 thiếu/không hợp lệ token, 403 thiếu quyền, 500 khi lỗi máy chủ.
- Kiểm thử HTTP dùng Prisma giả lập; chưa thử PostgreSQL thực, không chạy migration.
