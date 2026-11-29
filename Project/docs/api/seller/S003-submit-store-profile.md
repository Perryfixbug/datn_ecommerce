# S-003 Gửi hồ sơ cửa hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-003](../../specs/functions.md#L239) |
| Tham chiếu nghiệp vụ | U12; 1.75 |
| Actor | Người bán |
| Method/path | `POST /api/v1/seller/stores/{storeId}/submission` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Thông tin hồ sơ và tham chiếu tài liệu nếu cần.

### Response thành công

- Hồ sơ với trạng thái chờ duyệt.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Thiếu trường hoặc hồ sơ không được phép gửi.

### Quy tắc nghiệp vụ

- Gửi hồ sơ của gian hàng thuộc người bán đang đăng nhập. Admin xét từng gian hàng. Luồng tạo bản nháp và gửi lại sau từ chối cần tương thích trạng thái duyệt cấp gian hàng.

### Đối chiếu thiết kế

- Figma có tạo thêm cửa hàng và gửi xét duyệt riêng cho từng cửa hàng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=145-8530)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
