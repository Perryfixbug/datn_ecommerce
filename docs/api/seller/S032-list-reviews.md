# S-032 Xem đánh giá

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-reviews.tsp](../../../packages/api-spec/typespec/seller-reviews.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------- |
| Mã chức năng               | [S-032](../../specs/functions.md#L293)                                              |
| Tham chiếu nghiệp vụ       | U6; 1.103; R-07; R-18                                                               |
| Actor                      | Người bán                                                                           |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/reviews`                                       |
| Operation                  | `SellerStoreReviews_listSellerReviews`                                              |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; `storeId` phải thuộc người bán trong phiên. |

### Request

- Path `storeId`.
- Query `cursor` (`ReviewCursor`), `limit` 1–100 (mặc định 20), `kind` (`product`/`store`), `rating` 1–5, `replied` (`false` chỉ chưa phản hồi), `productId`.

### Response thành công

- `200 SellerReviewPage`: `items`, `nextCursor`, `total` (sau bộ lọc), `unrepliedCount` và `summary` (không phụ thuộc bộ lọc).
- Mỗi `SellerReview`: `reviewId`, `kind`, `orderId`, `orderCode`, `productId`/`productName` (null với đánh giá cửa hàng), `rating`, `content`, `imageUrls`, `buyerName`, `createdAt`, `reply`.

### Lỗi

- `400`: tham số sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng không tồn tại hoặc không thuộc người bán.

### Quy tắc nghiệp vụ

- Mới nhất trước, cùng thời điểm theo `reviewId` giảm dần.
- Không trả liên hệ của người mua.

### Đối chiếu thiết kế

- Route có `storeId` theo R-07 (một người bán nhiều gian hàng) thay cho `/seller/reviews`. Lọc theo sao và chưa phản hồi theo Figma. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=354-15780)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `SellerStoreReviews.listSellerReviews`. Chưa có handler NestJS và kiểm thử HTTP.
