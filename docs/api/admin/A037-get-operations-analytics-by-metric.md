# A-037 Lọc thống kê theo thời gian

> **ĐÃ LÀM**: bộ lọc trên GET /api/v1/admin/analytics/overview (A-036), không có route riêng. Tên file giữ nguyên để không làm gãy liên kết cũ.

- Không truyền query: từ khi vận hành đến thời điểm request; period=last7Days: 7 × 24 giờ trước thời điểm request đến thời điểm đó.
- Khoảng tùy chọn: from và to là thời điểm ISO 8601 có offset, phải truyền cùng nhau; server chuẩn hóa UTC, lọc DonHang.thoiGianDat theo [from, to). Phải có from < to và to không vượt thời điểm request.
- Không kết hợp period với from/to; giá trị period khác last7Days trả 400 VALIDATION_ERROR. Khoảng hợp lệ không có đơn trả tổng 0 và bốn trạng thái đều 0.
- Quyền như A-036: QuanTriVien/NhanVienVanHanh đang hoạt động. Không thay đổi dữ liệu hoặc chạy migration.
- TypeSpec: packages/api-spec/typespec/admin-analytics.tsp; runtime: apps/api/src/modules/admin-analytics; test HTTP: apps/api/test/admin-analytics.spec.ts.
