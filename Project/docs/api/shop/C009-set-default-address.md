# C-009 Đặt địa chỉ mặc định

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-009](../../specs/functions.md#L128)                                                                                     |
| Tham chiếu nghiệp vụ       | U4; 1.43                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/me/addresses/{addressId}/default`                                                                            |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- addressId.

### Response thành công

- Địa chỉ mặc định sau cập nhật.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Địa chỉ không tồn tại hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Chọn địa chỉ được ưu tiên khi đặt hàng.
- Cập nhật lựa chọn mặc định nhất quán khi ghi đồng thời.

### Liên kết triển khai

- [TypeSpec](../../../packages/api-spec/typespec/buyer-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts).
