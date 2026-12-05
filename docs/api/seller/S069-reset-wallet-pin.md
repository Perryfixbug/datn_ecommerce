# S-069 Khôi phục PIN

Trạng thái **ĐÃ LÀM**: `POST /api/v1/seller/wallet/pin/recovery` gửi mã xác nhận 6 số tới email tài khoản trong phiên (tối đa 1 lần mỗi phút, 503 khi chưa cấu hình SMTP); `POST /api/v1/seller/wallet/pin/reset` với `{ code, pin }` đặt PIN mới, gỡ khóa do nhập sai. Mã hiệu lực 10 phút, dùng một lần, sai 5 lần thì bị hủy.

Trước đây R-09 để chức năng này ngoài phạm vi dev; người dùng đã yêu cầu triển khai bản dev ngày 05/12/2026. [Quyết định review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).
