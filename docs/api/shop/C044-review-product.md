# C-044 Đánh giá sản phẩm đã mua

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-reviews.tsp](../../../packages/api-spec/typespec/shop-reviews.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-044](../../specs/functions.md#L188)                                                                                             |
| Tham chiếu nghiệp vụ       | U6; 1.101; R-18                                                                                                                    |
| Actor                      | Người mua                                                                                                                          |
| Method/path                | `GET /api/v1/orders/{orderId}/stores/{storeId}/reviews`<br>`POST /api/v1/orders/{orderId}/stores/{storeId}/reviews`                |
| Operation                  | `ShopOrderReviews_getOrderReviewStatus`, `ShopOrderReviews_createProductReview`                                                    |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua. Người mua lấy từ phiên; đơn chính phải thuộc người mua trước khi truy vấn đơn shop (R-03). |

### Request

- Path `orderId`, `storeId`: bigint dương dạng chuỗi.
- Body POST `ProductReviewInput`: `productId` (sản phẩm có dòng hàng trong đơn shop), `rating` 1–5, `content` 1–2000 ký tự có ký tự khác khoảng trắng, `imageUrls` tối đa 6 URL (`https://…` hoặc đường dẫn tương đối, tối đa 255 ký tự; tải ảnh qua `POST /api/v1/uploads/signature` với purpose `review-image`, xem [hướng dẫn](../../guides/media-uploads.md)).

### Response thành công

- `GET 200 OrderReviewStatus`: `canReview`, `reviewDeadline` (Hoàn thành + 30 ngày hoặc `null`), `products[]` gồm `productId`, tên/ảnh snapshot, `variantNames`, `review` đã gửi hoặc `null`, và `storeReview` (C-045).
- `POST 201 OwnReview`: `reviewId` dạng `product:orderId:storeId:productId`, `rating`, `content`, `imageUrls`, `createdAt`, `reply: null`.

### Lỗi

- `400`: ID hoặc body sai ràng buộc; `productId` không có trong đơn shop.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: đơn hoặc đơn shop không tồn tại hoặc không thuộc người mua.
- `409`: đơn shop chưa Hoàn thành, đã quá 30 ngày, hoặc sản phẩm đã được đánh giá (kể cả gửi lặp đồng thời).

### Quy tắc nghiệp vụ

- Chỉ người mua của đơn shop đã Hoàn thành, trong 30 ngày kể từ lúc Hoàn thành (R-18; thay mốc 15 ngày trong đặc tả gốc).
- Mỗi sản phẩm trong đơn shop một đánh giá; nhiều biến thể của cùng sản phẩm vẫn chỉ một đánh giá. Không sửa, không xóa; công bố ngay.
- Ràng buộc duy nhất theo `(orderId, storeId, productId)` chống ghi trùng khi retry; lần gửi thứ hai trả `409`.
- Lọc từ khóa nhạy cảm trong đặc tả gốc chưa được chốt nên không có trong hợp đồng.

### Đối chiếu thiết kế

- Danh sách dòng có thể đánh giá lấy từ `GET …/reviews`, chỉ hiện sản phẩm của đơn shop này. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=173-10548)
- Prisma `DanhGia` hiện có khóa theo biến thể `(idDonHang, idCuaHang, idBienThe)`; cần điều chỉnh sang theo sản phẩm khi triển khai.
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopOrderReviews.getOrderReviewStatus`, `ShopOrderReviews.createProductReview`. Chưa có handler NestJS và kiểm thử HTTP.
