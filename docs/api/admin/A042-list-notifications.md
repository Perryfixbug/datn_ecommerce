# A-042 Xem danh sách thông báo nhân viên

> **ĐÃ LÀM**: GET /api/v1/admin/notifications với TypeSpec, NestJS và test HTTP.

- Chỉ nhân viên sàn đang hoạt động có chức vụ QuanTriVien, NhanVienVanHanh hoặc KiemDuyetVien. ID người nhận lấy từ access token; không nhận ID từ query.
- Query: limit 1–100 (mặc định 20), cursor dạng thời gian UTC|ID và read=true/false (bỏ trống lấy tất cả). Sắp mới nhất trước, đồng thời điểm theo ID giảm dần; cursor lấy các bản ghi cũ hơn.
- Trả items gồm ID, loại, tiêu đề, nội dung, trạng thái đọc, thời gian gửi, chuỗi đối tượng liên quan, `target` (hiện chỉ `{ kind: "store", id }` cho hồ sơ cửa hàng chờ duyệt, client mở `/stores/{id}`; `null` với thông báo khác); nextCursor null khi hết và unreadCount của toàn bộ thông báo chưa đọc thuộc nhân viên, không phụ thuộc bộ lọc.
- 400 query sai, 401 thiếu token, 403 thiếu quyền, 500 lỗi máy chủ. Chỉ đọc, không ghi audit.
