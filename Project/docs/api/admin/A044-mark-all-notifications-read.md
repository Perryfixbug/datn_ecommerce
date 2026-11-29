# A-044 Đánh dấu tất cả thông báo đã đọc

> **ĐÃ LÀM**: POST /api/v1/admin/notifications/read-all với TypeSpec, NestJS và test HTTP.

- Quyền như A-042; không nhận ID người khác hoặc bộ lọc. Chỉ đổi daDoc=false thành true cho toàn bộ ThongBao của chính nhân viên.
- Thành công HTTP 200 trả updatedCount; gọi lặp khi không còn chưa đọc trả 0 và không đổi dữ liệu.
- 401 thiếu token, 403 thiếu quyền, 500 lỗi máy chủ. Không tạo audit hoặc thông báo mới.
