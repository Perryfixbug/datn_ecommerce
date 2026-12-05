# C-064 Đổi PIN

Trạng thái **ĐÃ LÀM**: `PUT /api/v1/wallet/pin` đặt PIN 6 số lần đầu hoặc đổi PIN (cần PIN hiện tại); sai 5 lần liên tiếp khóa 30 phút. Khôi phục PIN (C-065) vẫn ngoài phạm vi.

Trước đây R-09 để chức năng này ngoài phạm vi dev; người dùng đã yêu cầu triển khai bản dev ngày 05/12/2026. [Quyết định review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).
