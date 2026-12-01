# C-045 Đánh giá cửa hàng

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-reviews.tsp](../../../packages/api-spec/typespec/shop-reviews.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-045](../../specs/functions.md#L189)                                                                                        |
| Tham chiếu nghiệp vụ       | U6; 1.102; R-18                                                                                                               |
| Actor                      | Người mua (gửi); khách truy cập (đọc)                                                                                         |
| Method/path                | `POST /api/v1/orders/{orderId}/stores/{storeId}/store-review`<br>`GET /api/v1/stores/{storeId}/reviews`                       |
| Operation                  | `ShopOrderReviews_createStoreReview`, `ShopStoreReviews_listStoreReviews`                                                     |
| Xác thực và quyền truy cập | POST cần Bearer access token, vai trò người mua và đơn chính thuộc người mua. GET công khai cho gian hàng đã duyệt, hiển thị. |

### Request

- POST body `StoreReviewInput`: `rating` 1–5, `content` 1–2000 ký tự, `imageUrls` tối đa 6 URL.
- GET query giống C-021: `cursor`, `limit` 1–50 (mặc định 10), `rating`, `withImages`.

### Response thành công

- `POST 201 OwnReview` với `reviewId` dạng `store:orderId:storeId`.
- `GET 200 PublicReviewPage` (cùng cấu trúc C-021; `variantName` luôn `null`).

### Lỗi

- `400`: body, ID hoặc query sai ràng buộc.
- `401`/`403`: thiếu phiên hoặc không phải người mua (POST).
- `404`: đơn shop không thuộc người mua (POST); gian hàng không công khai (GET).
- `409`: đơn shop chưa Hoàn thành, quá 30 ngày hoặc đơn shop đã có đánh giá cửa hàng.

### Quy tắc nghiệp vụ

- Một đánh giá cửa hàng cho mỗi đơn shop đã Hoàn thành, trong 30 ngày (R-18). Đánh giá gắn với đơn shop, không với gian hàng chung chung, nên route nằm dưới `orders/{orderId}/stores/{storeId}` thay cho `POST /stores/{storeId}/reviews` đề xuất trước đây.
- Không sửa, công bố ngay; ràng buộc duy nhất `(orderId, storeId)` chống ghi trùng.
- Điểm trung bình cửa hàng trên thẻ/trang cửa hàng (C-015, C-018) lấy từ `summary` của nguồn này.

### Đối chiếu thiết kế

- Prisma hiện chưa có bảng đánh giá cửa hàng; cần bổ sung khi triển khai.
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopOrderReviews.createStoreReview`, `ShopStoreReviews.listStoreReviews`. Chưa có handler NestJS và kiểm thử HTTP.
