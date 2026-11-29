# C-029 Chọn sản phẩm để đặt hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-029](../../specs/functions.md#L158)                                                                                     |
| Tham chiếu nghiệp vụ       | U3; 1.35                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/checkout/preview`                                                                                            |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Danh sách ID dòng giỏ được chọn.

### Response thành công

- Thông tin đặt hàng và tổng dự kiến.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Không chọn dòng nào hoặc có dòng ngoài phạm vi.

### Quy tắc nghiệp vụ

- Các dòng được chọn có thể thuộc nhiều gian hàng. Dùng chung bước báo giá C-030. Backend kiểm tra quyền, tồn và dữ liệu của từng dòng.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
