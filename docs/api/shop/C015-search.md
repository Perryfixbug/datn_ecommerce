# C-015 Tìm kiếm sản phẩm, cửa hàng

Trạng thái **CHƯA LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Mã chức năng               | [C-015](../../specs/functions.md#L139)                           |
| Tham chiếu nghiệp vụ       | U1; 1.24                                                         |
| Actor                      | Khách truy cập hoặc người mua                                    |
| Method/path                | `GET /api/v1/search`                                             |
| Xác thực và quyền truy cập | Đề xuất đọc công khai; cá nhân hóa phụ thuộc chính sách dữ liệu. |

### Request

- Query `q`, `type`, `limit` và `cursor`. Chốt enum `type` trong TypeSpec. Frontend hiện gửi `products` cho tab sản phẩm.

### Response thành công

- Kết quả sản phẩm/gian hàng hoặc danh sách rỗng.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Query hoặc cursor không hợp lệ.

### Quy tắc nghiệp vụ

- Phân trang theo từng tab. Sản phẩm và gian hàng có bộ lọc riêng theo C-016. Chỉ trả dữ liệu công khai.

### Đối chiếu thiết kế

- Đề xuất tham số `type` cho tab sản phẩm/cửa hàng, với kết quả định kiểu theo tab và quy tắc phân trang riêng cần chốt. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=183-10301)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
