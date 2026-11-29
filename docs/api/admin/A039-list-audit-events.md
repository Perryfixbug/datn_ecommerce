# A-039 Xem thống kê vận hành

> **ĐÃ LÀM**: TypeSpec, module NestJS và kiểm thử HTTP với DB giả lập. Ánh xạ mã theo [functions.md](../../specs/functions.md) và kịch bản U18/1.120; tên file giữ nguyên để không làm gãy liên kết cũ.

- Method/path: GET /api/v1/admin/analytics/operations. Không phải API đọc AuditLog; cần mã riêng nếu duyệt API audit sau này.
- Quyền: nhân viên đang hoạt động có chức vụ QuanTriVien hoặc NhanVienVanHanh; access token bắt buộc.
- Query như A-037: mặc định từ khi vận hành đến lúc request, period=last7Days hoặc cặp from/to UTC; DonHang.thoiGianDat nằm trong [from, to). Không đếm DonHangRieng.
- Thành công 200: from (null nếu không giới hạn đầu), to (UTC), totalOrders (tất cả trạng thái), cancelledOrders (trạng thái Huy), cancelRate = cancelledOrders / totalOrders trong [0, 1]. Không nhân 100; khi không có đơn trả totalOrders=0, cancelledOrders=0 và cancelRate=null.
- Lỗi: 400 nếu khoảng thời gian sai, 401 thiếu/token không hợp lệ, 403 thiếu quyền, 500 lỗi nội bộ.
- Chỉ đọc, không tạo audit, thông báo hoặc migration; chưa kiểm thử trên PostgreSQL thực.
