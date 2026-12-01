# A-043 Xem chi tiết thông báo nhân viên

> **ĐÃ LÀM**: GET /api/v1/admin/notifications/{notificationId} với TypeSpec, NestJS và test HTTP.

- Quyền như A-042; chỉ đọc thông báo thuộc chính tài khoản. ID sai hoặc vượt bigint PostgreSQL trả 400; thông báo không tồn tại hoặc thuộc người khác trả 404.
- Khi mở, cập nhật daDoc=true trong cùng transaction; mở lại không ghi thêm. Trả nội dung đầy đủ và read=true.
- relatedObject chỉ là chuỗi định danh. API không tự mở hay cấp quyền trên đối tượng liên quan; client phải gọi API chi tiết của đối tượng và chịu kiểm tra quyền riêng. `target` (`kind` `store`) chỉ là gợi ý điều hướng tới trang duyệt cửa hàng; A-003 vẫn kiểm tra quyền. Không tạo audit hoặc thông báo mới.
