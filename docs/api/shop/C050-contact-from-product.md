# C-050 Liên hệ từ trang sản phẩm

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-messaging.tsp](../../../packages/api-spec/typespec/shop-messaging.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                |
| -------------------------- | ------------------------------------------------------- |
| Mã chức năng               | [C-050](../../specs/functions.md#L199)                  |
| Tham chiếu nghiệp vụ       | U2; U8; 1.108                                           |
| Actor                      | Người mua                                               |
| Method/path                | `POST /api/v1/conversations`                            |
| Operation                  | `ShopConversations_openConversation` (dùng chung C-049) |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua.                 |

### Request

- Body `ContactInput` với `productId`; backend suy ra gian hàng từ sản phẩm.

### Response thành công

- `200`/`201 OpenedConversation` như C-049, kèm `product` (`productId`, `name`, `imageUrl`, `price` VND chuỗi số nguyên là giá thấp nhất trong biến thể đang bán).

### Lỗi

- `400`: body sai ràng buộc.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: sản phẩm không tồn tại hoặc không công khai theo R-17.

### Quy tắc nghiệp vụ

- Dùng lại hội thoại theo `(buyerId, storeId)` như C-049.
- `product` chỉ là ngữ cảnh để client hiển thị thẻ sản phẩm trong khung soạn tin; không tự gửi tin và không lưu vào hội thoại (bảng `TinNhan` hiện chỉ lưu văn bản).

### Liên kết triển khai

- TypeSpec: `ShopConversations.openConversation`. Chưa có handler NestJS và kiểm thử HTTP.
