# S-033 Phản hồi đánh giá

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-reviews.tsp](../../../packages/api-spec/typespec/seller-reviews.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-033](../../specs/functions.md#L294)                                                         |
| Tham chiếu nghiệp vụ       | U6; 1.104; R-18                                                                                |
| Actor                      | Người bán                                                                                      |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/reviews/{reviewId}/reply`                                |
| Operation                  | `SellerStoreReviews_replyToReview`                                                             |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; gian hàng thuộc người bán và đánh giá thuộc gian hàng. |

### Request

- Path `storeId`; `reviewId` dạng `product:orderId:storeId:productId` hoặc `store:orderId:storeId`.
- Body `ReplyInput`: `content` 1–1000 ký tự, có ký tự khác khoảng trắng.

### Response thành công

- `201 SellerReview` với `reply` (`content`, `repliedAt`).

### Lỗi

- `400`: ID hoặc body sai ràng buộc.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng hoặc đánh giá không thuộc người bán.
- `409`: đánh giá đã có phản hồi (kể cả gửi đồng thời).

### Quy tắc nghiệp vụ

- Mỗi đánh giá chỉ phản hồi một lần; không sửa, không xóa (R-18). Phản hồi hiển thị ngay dưới đánh giá công khai (C-021/C-045).
- Ghi phản hồi có điều kiện "chưa có phản hồi" và tạo thông báo cho người mua trong cùng giao dịch.

### Liên kết triển khai

- TypeSpec: `SellerStoreReviews.replyToReview`. Chưa có handler NestJS và kiểm thử HTTP.
