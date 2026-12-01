# C-049 Liên hệ từ trang cửa hàng

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-messaging.tsp](../../../packages/api-spec/typespec/shop-messaging.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                |
| -------------------------- | ------------------------------------------------------- |
| Mã chức năng               | [C-049](../../specs/functions.md#L198)                  |
| Tham chiếu nghiệp vụ       | U8; 1.107                                               |
| Actor                      | Người mua                                               |
| Method/path                | `POST /api/v1/conversations`                            |
| Operation                  | `ShopConversations_openConversation` (dùng chung C-050) |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua.                 |

### Request

- Body `ContactInput` với `storeId`. Truyền đúng một trong `storeId` hoặc `productId`; cả hai hoặc không có trường nào trả `400`.

### Response thành công

- `200 OpenedConversation` khi hội thoại người mua–gian hàng đã tồn tại; `201` khi vừa tạo.
- Body: `conversation` (`BuyerConversation` như C-046) và `product: null`.

### Lỗi

- `400`: body sai ràng buộc.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: gian hàng không tồn tại hoặc không công khai.

### Quy tắc nghiệp vụ

- Mỗi cặp `(buyerId, storeId)` chỉ có một hội thoại; khóa này chính là `conversationId`, nên gọi lặp hoặc gọi đồng thời không tạo trùng.
- Mở hội thoại không tự gửi tin; trả lời tự động chỉ xét khi người mua gửi tin (C-048).

### Liên kết triển khai

- TypeSpec: `ShopConversations.openConversation`. Chưa có handler NestJS và kiểm thử HTTP.
