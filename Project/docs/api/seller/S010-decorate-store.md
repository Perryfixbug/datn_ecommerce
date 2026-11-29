# S-010 Trang trí cửa hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-010](../../specs/functions.md#L251) |
| Tham chiếu nghiệp vụ | U14; 1.81 |
| Actor | Người bán |
| Method/path | `GET /api/v1/seller/stores/{storeId}/appearance`<br>`PATCH /api/v1/seller/stores/{storeId}/appearance` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Cấu hình hiển thị máy tính và điện thoại.

### Response thành công

- Cấu hình giao diện gian hàng.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Dữ liệu bố cục hoặc media sai.

### Quy tắc nghiệp vụ

- Cấu hình trang chủ cửa hàng cho máy tính và điện thoại.
- Chốt cấu trúc bố cục và vòng đời lưu/hiển thị.

### Đối chiếu thiết kế

- Đề xuất cấu hình desktop/mobile, mẫu bìa, banner và tối đa bốn sản phẩm nổi bật. Quy tắc công bố/xem trước và media cần chốt. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-14498)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
