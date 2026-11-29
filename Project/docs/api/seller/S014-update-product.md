# S-014 Cập nhật sản phẩm

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường | Nội dung |
| --- | --- |
| Mã chức năng | [S-014](../../specs/functions.md#L260) |
| Tham chiếu nghiệp vụ | U11; 1.67 |
| Actor | Người bán |
| Method/path | `PATCH /api/v1/seller/stores/{storeId}/products/{productId}` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Các trường sản phẩm và tham chiếu ảnh cần thay đổi.

### Response thành công

- Sản phẩm sau cập nhật cùng trạng thái hiển thị. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Trường sai hoặc sản phẩm ngoài phạm vi.

### Quy tắc nghiệp vụ

- Áp dụng thay đổi hợp lệ của gian hàng sở hữu. Bỏ bước duyệt lại thủ công. Khóa của Admin vẫn có hiệu lực sau khi người bán chỉnh sửa.

### Đối chiếu thiết kế

- Tách ý định hiển thị của người bán, tồn kho và khóa của Admin. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=451-16414)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
