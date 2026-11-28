# A-040 Xem thống kê tăng trưởng

> **ĐÃ LÀM**: hợp đồng TypeSpec, route GET /api/v1/admin/analytics/growth và kiểm thử HTTP. Theo [functions.md](../../specs/functions.md), U18/1.121.

- Quyền đọc: QuanTriVien/NhanVienVanHanh đang hoạt động; yêu cầu access token.
- Query giống A-037: mặc định last7Days (7 x 24 giờ), hoặc from/to ISO 8601 có offset; to không vượt quá thời điểm request.
- Response gồm from, to và đúng hai snapshot points tại from/to. Mỗi điểm có số NguoiDung/CuaHang đã tạo trước mốc, không phân biệt trạng thái. inactiveUsers chỉ tính tại mốc to: tài khoản chưa từng đăng nhập hoặc lanDangNhapCuoi trước to trừ sáu tháng lịch UTC. Mốc from trả null vì schema không lưu lịch sử đăng nhập để tái dựng quá khứ.
- Không thể đo mọi lần truy cập: schema chỉ có lần đăng nhập cuối. Đây là snapshot tích lũy, không phải phần trăm tăng trưởng hoặc lịch sử truy cập.
- 400 khi query sai, 401 chưa xác thực, 403 thiếu quyền, 500 lỗi nội bộ. Chỉ đọc, không ghi audit hoặc migration.
