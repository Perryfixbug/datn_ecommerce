# S-018 Thiết lập giá sỉ

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-018](../../specs/functions.md#L264) |
| Tham chiếu nghiệp vụ | U11; 1.71 |
| Actor | Người bán |
| Method/path | `PUT /api/v1/seller/stores/{storeId}/products/{productId}/wholesale-prices` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Các khoảng số lượng và đơn giá.

### Response thành công

- Bảng giá sỉ sau cập nhật.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Khoảng chồng nhau hoặc đơn giá cao hơn giá lẻ.

### Quy tắc nghiệp vụ

- Cấu hình đơn giá theo khoảng số lượng; chặn khoảng chồng nhau hoặc giá sỉ cao hơn giá lẻ; hiển thị trên trang sản phẩm.
- Chốt giá sỉ theo sản phẩm hay biến thể và cách kết hợp voucher.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
