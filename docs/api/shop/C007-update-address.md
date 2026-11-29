# C-007 Sửa địa chỉ

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [C-007](../../specs/functions.md#L126)                                                                             |
| Tham chiếu nghiệp vụ       | U4; 1.41                                                                                                           |
| Actor                      | Người mua                                                                                                          |
| Method/path                | `GET /api/v1/me/addresses`<br>`PATCH /api/v1/me/addresses/{addressId}`                                             |
| Xác thực và quyền truy cập | Yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- GET đọc sổ địa chỉ của người mua đang đăng nhập. PATCH gửi đủ các trường của biểu mẫu [thêm địa chỉ](C006-create-address.md) và chọn tỉnh/thành, xã/phường theo mã danh mục.

### Response và lỗi

- HTTP 200. PATCH trả địa chỉ đã cập nhật và giữ cờ mặc định. GET trả danh sách gồm các trường hiển thị và mã địa chính nếu ánh xạ được. Với địa chỉ cũ chưa ánh xạ được, người mua chọn lại địa chính khi sửa.
- HTTP 400 nếu dữ liệu không hợp lệ. HTTP 404 nếu địa chỉ không tồn tại hoặc thuộc tài khoản khác.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/buyer-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
