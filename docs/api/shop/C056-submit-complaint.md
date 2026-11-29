# C-056 Gửi khiếu nại

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-056](../../specs/functions.md#L210)                                                                                     |
| Tham chiếu nghiệp vụ       | U22; 1.124                                                                                                                 |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/complaints`                                                                                                  |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Đơn liên quan, nội dung và bằng chứng.

### Response thành công

- Hồ sơ khiếu nại đã tiếp nhận.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Đơn ngoài phạm vi hoặc nội dung rỗng.

### Quy tắc nghiệp vụ

- Chọn đơn liên quan, nhập nội dung không trống và bằng chứng để gửi sàn.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
