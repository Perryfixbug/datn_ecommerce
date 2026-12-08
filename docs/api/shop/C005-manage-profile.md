# C-005 Cập nhật hồ sơ cá nhân

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-005](../../specs/functions.md#L124)                                                                                     |
| Tham chiếu nghiệp vụ       | U4; 1.39                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `GET /api/v1/me`<br>`PATCH /api/v1/me`                                                                                     |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- PATCH nhận tên từ 1 đến 100 ký tự và từ chối tên chỉ có khoảng trắng.
- `birthDate` (YYYY-MM-DD) phải trước ngày hiện tại theo giờ Việt Nam và không trước 1900-01-01; `gender` là `Nam`, `Nu` hoặc `Khac`. Không gửi thì giữ nguyên, gửi `null` thì xóa.

### Response thành công

- Hồ sơ của tài khoản hiện tại.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Trường không hợp lệ, gồm ngày sinh không trước hôm nay: 400 `VALIDATION_ERROR`.

### Quy tắc nghiệp vụ

- Xem, chỉnh sửa thông tin hồ sơ theo biểu mẫu tài khoản.
- GET /me trả ID, tên, email, điện thoại, ngày sinh, giới tính (null khi chưa khai báo) và ảnh đại diện. GET /auth/me tiếp tục trả danh tính phiên.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/buyer-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
