# C-021 Xem đánh giá sản phẩm

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-reviews.tsp](../../../packages/api-spec/typespec/shop-reviews.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                  |
| -------------------------- | --------------------------------------------------------- |
| Mã chức năng               | [C-021](../../specs/functions.md#L150)                    |
| Tham chiếu nghiệp vụ       | U2; 1.28; R-18                                            |
| Actor                      | Khách truy cập hoặc người mua                             |
| Method/path                | `GET /api/v1/products/{productId}/reviews`                |
| Operation                  | `ShopProductReviews_listProductReviews`                   |
| Xác thực và quyền truy cập | Công khai, không cần token. Không cá nhân hóa theo phiên. |

### Request

- Path `productId`: bigint dương dạng chuỗi.
- Query `cursor` (`ReviewCursor`, `<thời điểm UTC>|<ReviewId>`), `limit` 1–50, mặc định 10.
- Query `rating` 1–5 lọc đúng số sao; `withImages=true` chỉ lấy đánh giá có ảnh.

### Response thành công

- `200 PublicReviewPage`: `items`, `nextCursor`, `total` (sau bộ lọc) và `summary` (`average` một chữ số thập phân hoặc `null`, `total`, `breakdown.one…five`) tính trên toàn bộ đánh giá của sản phẩm, không phụ thuộc bộ lọc.
- Mỗi `PublicReview` gồm `reviewId`, `rating`, `content`, `imageUrls`, `reviewerName` đã che, `variantName`, `createdAt`, `reply` (phản hồi một lần của shop hoặc `null`).
- Không trả ID người mua, mã đơn hay dữ liệu liên hệ. Sản phẩm chưa có đánh giá trả `items: []`, `total: 0`, `summary.average: null`.

### Lỗi

- `400`: `productId`, `cursor`, `limit` hoặc `rating` sai định dạng.
- `404`: sản phẩm không tồn tại hoặc không công khai theo R-17.

### Quy tắc nghiệp vụ

- Thứ tự mới nhất trước, cùng thời điểm theo `reviewId` giảm dần; cursor ổn định khi có đánh giá mới.
- Đánh giá được công bố ngay khi người mua gửi (R-18), không có bước duyệt.

### Đối chiếu thiết kế

- Bộ lọc số sao và thống kê sao cho thanh lọc. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=82-5095)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopProductReviews.listProductReviews`. Chưa có handler NestJS và kiểm thử HTTP.
