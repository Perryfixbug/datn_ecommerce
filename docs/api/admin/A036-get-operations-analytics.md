# A-036 Xem thống kê tổng quan

> **ĐÃ LÀM**: hợp đồng TypeSpec, module NestJS và kiểm thử HTTP. Tên file giữ nguyên để không làm gãy liên kết cũ.

- Method/path: GET /api/v1/admin/analytics/overview; A-037 lọc thời gian trên cùng endpoint.
- Quyền: access token của nhân viên đang hoạt động, chức vụ QuanTriVien hoặc NhanVienVanHanh. KiemDuyetVien không có quyền đọc thống kê này.
- Mặc định không truyền query: thống kê mọi DonHang từ khi sàn bắt đầu vận hành tới thời điểm request (không bao gồm mốc cuối).
- Thành công 200: from (null khi không giới hạn đầu), to (ISO 8601 UTC), totalOrders và byStatus gồm Cho, ThanhCong, ThatBai, Huy; trạng thái không có đơn có giá trị 0. Tổng và các nhóm dùng DonHang.thoiGianDat, không phải DonHangRieng.
- Không trả tiền, doanh thu, tỷ lệ hủy, tăng trưởng hay xếp hạng; các chỉ số đó thuộc A-038–A-041 và chưa được chốt.
- Lỗi: 400 VALIDATION_ERROR nếu khoảng sai; 401 thiếu/token sai; 403 thiếu quyền; 500 lỗi nội bộ không lộ DB.
- Chỉ đọc; không ghi audit, gửi thông báo hoặc tạo migration.
- TypeSpec: packages/api-spec/typespec/admin-analytics.tsp; runtime: apps/api/src/modules/admin-analytics; test HTTP: apps/api/test/admin-analytics.spec.ts.
