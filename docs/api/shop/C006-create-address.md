# C-006 Thêm địa chỉ

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [C-006](../../specs/functions.md#L125)                                                                             |
| Tham chiếu nghiệp vụ       | U4; 1.40                                                                                                           |
| Actor                      | Người mua                                                                                                          |
| Method/path                | `POST /api/v1/me/addresses`                                                                                        |
| Xác thực và quyền truy cập | Yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Gửi `recipientName`, `phone`, `detail`, `type` (`NhaRieng` hoặc `VanPhong`), `provinceCode` và `wardCode`.
- Chọn tỉnh/thành ở `GET /api/v1/locations/provinces` rồi chọn xã, phường hoặc đặc khu thuộc tỉnh/thành ở `GET /api/v1/locations/provinces/{provinceCode}/wards`. Mã có thể bắt đầu bằng số 0. Danh mục tại ngày 29/11/2026 gồm 34 tỉnh/thành và 3.321 đơn vị cấp xã. [Danh mục Cục Thống kê](https://danhmuchanhchinh.nso.gov.vn/Lich_Su_Moi.aspx)

### Response và lỗi

- HTTP 201 trả địa chỉ mới. Nếu người mua chưa có địa chỉ mặc định, địa chỉ mới được đặt làm mặc định.
- HTTP 400 nếu dữ liệu sai hoặc mã cấp xã nằm ngoài tỉnh/thành đã chọn. HTTP 409 nếu ghi đồng thời bị xung đột.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/buyer-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
