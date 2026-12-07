# Shop API

Tài liệu API người mua theo [đặc tả chức năng](../specs/functions.md#3-người-mua--c). Các route dùng tiền tố `/api/v1`. Method/path trong bảng lấy theo hợp đồng TypeSpec trong `packages/api-spec/typespec/shop-*.tsp` và `buyer-account.tsp`; mã hoãn hoặc bỏ chỉ giữ đề xuất cũ để truy vết.

Xem [đối chiếu Figma Anha và API Admin](shop-seller-alignment.md) cho yêu cầu màn hình, đề xuất tích hợp và các điểm cần review.

Các quyết định mới nhất nằm trong [biên bản review 29/11/2026](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026). Xem [điều kiện viết hợp đồng](shop-seller-api-handoff.md) để đối chiếu frontend và các mốc triển khai.

## Quy ước trạng thái

| Trạng thái            | Ý nghĩa                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| **ĐÃ LÀM**            | Có hợp đồng TypeSpec/OpenAPI, handler NestJS và kiểm thử HTTP.                                          |
| **CÓ HỢP ĐỒNG**       | Đã có TypeSpec/OpenAPI dùng được cho mã chức năng, chưa ghi nhận handler hoặc kiểm thử riêng cho mã đó. |
| **CHƯA LÀM**          | Có đề xuất API, chưa có hợp đồng hoặc handler tương ứng.                                                |
| **CẦN XÁC NHẬN**      | Chưa triển khai vì còn quyết định nghiệp vụ hoặc tích hợp cần chốt.                                     |
| **HOÃN**              | Đã quyết định lùi sang giai đoạn sau; không có operation TypeSpec.                                      |
| **BỎ KHỎI THIẾT KẾ**  | Giữ mã để truy vết quyết định bỏ chức năng.                                                             |
| **NGOÀI PHẠM VI DEV** | Giữ mã cho giai đoạn sau khi có quyết định triển khai.                                                  |

## Tổng quan tiến độ

**58/69 mã đã triển khai đầy đủ.** Có 2 mã có hợp đồng dùng chung operation của C-030, 1 mã hoãn và 8 mã đã bỏ hoặc ngoài phạm vi dev. Không còn mã ở trạng thái **CHƯA LÀM** hoặc **CẦN XÁC NHẬN**.

| Mã          | Phạm vi                        | Đã làm | Có hợp đồng | Cần xác nhận | Hoãn | Bỏ/ngoài phạm vi dev |
| ----------- | ------------------------------ | -----: | ----------: | -----------: | ---: | -------------------: |
| C-001–C-011 | Tài khoản và địa chỉ           |     10 |           0 |            0 |    0 |                    1 |
| C-012–C-019 | Khám phá sản phẩm và gian hàng |      8 |           0 |            0 |    0 |                    0 |
| C-020–C-029 | Chi tiết sản phẩm và giỏ hàng  |      8 |           2 |            0 |    0 |                    0 |
| C-030–C-037 | Đặt hàng và thanh toán         |      8 |           0 |            0 |    0 |                    0 |
| C-038–C-043 | Theo dõi đơn và hoàn hàng      |      6 |           0 |            0 |    0 |                    0 |
| C-044–C-045 | Đánh giá                       |      2 |           0 |            0 |    0 |                    0 |
| C-046–C-054 | Nhắn tin, thông báo và chatbot |      8 |           0 |            0 |    1 |                    0 |
| C-055–C-058 | Khiếu nại và báo cáo           |      4 |           0 |            0 |    0 |                    0 |
| C-059–C-066 | Ví điện tử có điều kiện        |      5 |           0 |            0 |    0 |                    3 |

Điểm nghiệp vụ còn mở ảnh hưởng Shop: công thức phí giao (R-21, hợp đồng vẫn giữ trường phí giao), cơ chế đếm thời gian cho các mốc tự chuyển trạng thái và hết hạn VNPay (R-13, R-16) và chatbot C-054 (R-18). Quy tắc gợi ý C-013 đã chốt là điểm lai nội dung, đồng tương tác có co, phổ biến và phiên (xem C-013).

## Mức kiểm chứng

- C-003 và C-011 dùng handler Auth chung. `GET /api/v1/auth/me` trả danh tính phiên, còn `POST /api/v1/auth/refresh` làm mới phiên. [Đối chiếu kiểm thử](shop/test-coverage.md)
- [OpenAPI Shop](../../packages/api-spec/generated/shop-openapi.yaml) gồm tài khoản Buyer, catalog công khai, giỏ hàng, checkout/VNPay, đơn hàng và hoàn hàng, đánh giá, nhắn tin, thông báo, khiếu nại/báo cáo và Ví Anhà. Mỗi nhóm có handler NestJS và suite HTTP `apps/api/test/shop-*.spec.ts`.
- Login, refresh và logout khai báo HTTP `200` trong đặc tả nhưng controller hiện trả `201`. Đăng ký Buyer khai báo và trả `201`. [Kiểm thử API hiện có](admin/test-coverage.md)
- `pnpm codegen` sinh OpenAPI, schema Zod và API client từ TypeSpec. [Swagger UI local](swagger-ui.md) có trang [Shop](http://localhost:4000/docs/shop/).

## Quy ước thiết kế

- API yêu cầu đăng nhập lấy danh tính từ phiên. Backend kiểm tra quyền sở hữu địa chỉ, giỏ, đơn, hồ sơ và các tài nguyên riêng tư.
- Dùng kiểu dùng chung `ApiId`, `VndAmount`, `VietnamDateTime`, `ListResponse<T>` và `ErrorResponse` theo [quy ước API](common-conventions.md).
- Thanh toán không có route riêng: C-034–C-036 chọn `paymentMethod` (`Vi`, `QR`, `COD`) trong `POST /api/v1/orders`. VNPay dùng thêm Return URL và IPN. [Các chính sách cần xác nhận](../specs/functions.md#6-nội-dung-cần-xác-nhận)

## 1. Tài khoản và địa chỉ

| Mã và chức năng                                                | Method/path                                                                 | Trạng thái           |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------- |
| [C-001 Đăng ký tài khoản](shop/C001-register.md)               | `POST /api/v1/auth/register`                                                | **ĐÃ LÀM**           |
| [C-002 Xác nhận đăng ký](shop/C002-verify-registration.md)     | —                                                                           | **BỎ KHỎI THIẾT KẾ** |
| [C-003 Đăng nhập](shop/C003-login.md)                          | `POST /api/v1/auth/login`                                                   | **ĐÃ LÀM**           |
| [C-004 Khôi phục mật khẩu](shop/C004-recover-password.md)      | `POST /api/v1/auth/password-recovery`<br>`POST /api/v1/auth/password-reset` | **ĐÃ LÀM**           |
| [C-005 Cập nhật hồ sơ cá nhân](shop/C005-manage-profile.md)    | `GET /api/v1/me`<br>`PATCH /api/v1/me`                                      | **ĐÃ LÀM**           |
| [C-006 Thêm địa chỉ](shop/C006-create-address.md)              | `POST /api/v1/me/addresses`                                                 | **ĐÃ LÀM**           |
| [C-007 Sửa địa chỉ](shop/C007-update-address.md)               | `GET /api/v1/me/addresses`<br>`PATCH /api/v1/me/addresses/{addressId}`      | **ĐÃ LÀM**           |
| [C-008 Xóa địa chỉ](shop/C008-delete-address.md)               | `DELETE /api/v1/me/addresses/{addressId}`                                   | **ĐÃ LÀM**           |
| [C-009 Đặt địa chỉ mặc định](shop/C009-set-default-address.md) | `POST /api/v1/me/addresses/{addressId}/default`                             | **ĐÃ LÀM**           |
| [C-010 Đổi mật khẩu](shop/C010-change-password.md)             | `POST /api/v1/me/password`                                                  | **ĐÃ LÀM**           |
| [C-011 Đăng xuất](shop/C011-logout.md)                         | `POST /api/v1/auth/logout`                                                  | **ĐÃ LÀM**           |

## 2. Khám phá sản phẩm và gian hàng

| Mã và chức năng                                                                        | Method/path                                                                                                                          | Trạng thái |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| [C-012 Xem trang chủ](shop/C012-get-homepage.md)                                       | `GET /api/v1/homepage`<br>`GET /api/v1/categories`<br>`GET /api/v1/products`                                                         | **ĐÃ LÀM** |
| [C-013 Xem sản phẩm gợi ý](shop/C013-get-recommendations.md)                           | `GET /api/v1/products/recommendations`                                                                                               | **ĐÃ LÀM** |
| [C-014 Xem gợi ý từ khóa](shop/C014-suggest-keywords.md)                               | `GET /api/v1/search/suggestions`                                                                                                     | **ĐÃ LÀM** |
| [C-015 Tìm kiếm sản phẩm, cửa hàng](shop/C015-search.md)                               | `GET /api/v1/search`<br>`GET /api/v1/search/stores`                                                                                  | **ĐÃ LÀM** |
| [C-016 Lọc kết quả tìm kiếm](shop/C016-filter-search.md)                               | Tham số lọc của `GET /api/v1/search`, `GET /api/v1/search/stores`, `GET /api/v1/products` và `GET /api/v1/stores/{storeId}/products` | **ĐÃ LÀM** |
| [C-017 Sắp xếp kết quả tìm kiếm](shop/C017-sort-search.md)                             | Tham số `sort` của `GET /api/v1/search`, `GET /api/v1/products` và `GET /api/v1/stores/{storeId}/products`                           | **ĐÃ LÀM** |
| [C-018 Xem trang cửa hàng](shop/C018-get-store.md)                                     | `GET /api/v1/stores/{storeId}`<br>`GET /api/v1/stores/{storeId}/products`                                                            | **ĐÃ LÀM** |
| [C-019 Xem sản phẩm theo danh mục cửa hàng](shop/C019-list-store-category-products.md) | `GET /api/v1/stores/{storeId}/products?shopCategoryId={categoryId}`                                                                  | **ĐÃ LÀM** |

## 3. Chi tiết sản phẩm và giỏ hàng

| Mã và chức năng                                                        | Method/path                                                                    | Trạng thái      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------- |
| [C-020 Xem chi tiết sản phẩm](shop/C020-get-product.md)                | `GET /api/v1/products/{productId}`                                             | **ĐÃ LÀM**      |
| [C-021 Xem đánh giá sản phẩm](shop/C021-list-product-reviews.md)       | `GET /api/v1/products/{productId}/reviews`                                     | **ĐÃ LÀM**      |
| [C-022 Chọn biến thể, số lượng](shop/C022-get-product-variant.md)      | `GET /api/v1/products/{productId}/variants/{variantId}`                        | **ĐÃ LÀM**      |
| [C-023 Thêm vào giỏ](shop/C023-add-cart-item.md)                       | `POST /api/v1/cart/items`                                                      | **ĐÃ LÀM**      |
| [C-024 Mua ngay](shop/C024-buy-now.md)                                 | `POST /api/v1/checkout/preview` với nguồn một biến thể (operation của C-030)   | **CÓ HỢP ĐỒNG** |
| [C-025 Xem giỏ hàng](shop/C025-get-cart.md)                            | `GET /api/v1/cart`                                                             | **ĐÃ LÀM**      |
| [C-026 Cập nhật số lượng trong giỏ](shop/C026-update-cart-quantity.md) | `PATCH /api/v1/cart/items/{itemId}`                                            | **ĐÃ LÀM**      |
| [C-027 Đổi biến thể trong giỏ](shop/C027-change-cart-variant.md)       | `PATCH /api/v1/cart/items/{itemId}`                                            | **ĐÃ LÀM**      |
| [C-028 Xóa sản phẩm khỏi giỏ](shop/C028-remove-cart-item.md)           | `DELETE /api/v1/cart/items/{itemId}`                                           | **ĐÃ LÀM**      |
| [C-029 Chọn sản phẩm để đặt hàng](shop/C029-select-cart-items.md)      | `POST /api/v1/checkout/preview` với các dòng giỏ đã chọn (operation của C-030) | **CÓ HỢP ĐỒNG** |

## 4. Đặt hàng và thanh toán

| Mã và chức năng                                                         | Method/path                                                                                                                                                                 | Trạng thái |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [C-030 Kiểm tra thông tin đặt hàng](shop/C030-preview-checkout.md)      | `POST /api/v1/checkout/preview`                                                                                                                                             | **ĐÃ LÀM** |
| [C-031 Chọn địa chỉ nhận hàng](shop/C031-select-checkout-address.md)    | `PATCH /api/v1/checkout/{checkoutId}/address`                                                                                                                               | **ĐÃ LÀM** |
| [C-032 Thêm địa chỉ khi đặt hàng](shop/C032-create-checkout-address.md) | `POST /api/v1/me/addresses`<br>`PATCH /api/v1/checkout/{checkoutId}/address`                                                                                                | **ĐÃ LÀM** |
| [C-033 Áp dụng voucher cửa hàng](shop/C033-apply-store-voucher.md)      | `GET /api/v1/checkout/{checkoutId}/stores/{storeId}/vouchers`<br>`POST /api/v1/checkout/{checkoutId}/vouchers`<br>`DELETE /api/v1/checkout/{checkoutId}/vouchers/{storeId}` | **ĐÃ LÀM** |
| [C-034 Thanh toán bằng ví](shop/C034-pay-with-wallet.md)                | `POST /api/v1/orders` với `paymentMethod = "Vi"` và `walletPin`                                                                                                             | **ĐÃ LÀM** |
| [C-035 Thanh toán chuyển khoản QR](shop/C035-pay-with-qr.md)            | `POST /api/v1/orders` với `paymentMethod = "QR"`<br>`GET /api/v1/checkout/vnpay/return`<br>`GET /api/v1/payments/vnpay/ipn`                                                 | **ĐÃ LÀM** |
| [C-036 Thanh toán khi nhận hàng](shop/C036-select-cod.md)               | `POST /api/v1/orders` với `paymentMethod = "COD"`                                                                                                                           | **ĐÃ LÀM** |
| [C-037 Xác nhận đặt hàng](shop/C037-place-order.md)                     | `POST /api/v1/orders`                                                                                                                                                       | **ĐÃ LÀM** |

## 5. Theo dõi đơn và hoàn hàng

| Mã và chức năng                                                   | Method/path                                                                                                                | Trạng thái |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [C-038 Xem lịch sử đơn hàng](shop/C038-list-orders.md)            | `GET /api/v1/orders`                                                                                                       | **ĐÃ LÀM** |
| [C-039 Xem chi tiết đơn hàng](shop/C039-get-order.md)             | `GET /api/v1/orders/{orderId}/stores/{storeId}`                                                                            | **ĐÃ LÀM** |
| [C-040 Hủy đơn hàng](shop/C040-cancel-order.md)                   | `POST /api/v1/orders/{orderId}/stores/{storeId}/cancellation`                                                              | **ĐÃ LÀM** |
| [C-041 Xác nhận đã nhận hàng](shop/C041-confirm-order-receipt.md) | `POST /api/v1/orders/{orderId}/stores/{storeId}/receipt`                                                                   | **ĐÃ LÀM** |
| [C-042 Gửi yêu cầu hoàn hàng](shop/C042-request-return.md)        | `POST /api/v1/orders/{orderId}/stores/{storeId}/return`                                                                    | **ĐÃ LÀM** |
| [C-043 Theo dõi kết quả hoàn hàng](shop/C043-track-return.md)     | `GET /api/v1/orders/{orderId}/stores/{storeId}/return`<br>`POST /api/v1/orders/{orderId}/stores/{storeId}/return/shipment` | **ĐÃ LÀM** |

## 6. Đánh giá

| Mã và chức năng                                               | Method/path                                                                                                         | Trạng thái |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------- |
| [C-044 Đánh giá sản phẩm đã mua](shop/C044-review-product.md) | `GET /api/v1/orders/{orderId}/stores/{storeId}/reviews`<br>`POST /api/v1/orders/{orderId}/stores/{storeId}/reviews` | **ĐÃ LÀM** |
| [C-045 Đánh giá cửa hàng](shop/C045-review-store.md)          | `POST /api/v1/orders/{orderId}/stores/{storeId}/store-review`<br>`GET /api/v1/stores/{storeId}/reviews`             | **ĐÃ LÀM** |

## 7. Nhắn tin, thông báo và chatbot

| Mã và chức năng                                                      | Method/path                                                                                                 | Trạng thái |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------- |
| [C-046 Xem danh sách trò chuyện](shop/C046-list-conversations.md)    | `GET /api/v1/conversations`                                                                                 | **ĐÃ LÀM** |
| [C-047 Xem nội dung trò chuyện](shop/C047-list-messages.md)          | `GET /api/v1/conversations/{conversationId}/messages`<br>`POST /api/v1/conversations/{conversationId}/read` | **ĐÃ LÀM** |
| [C-048 Gửi tin nhắn](shop/C048-send-message.md)                      | `POST /api/v1/conversations/{conversationId}/messages`                                                      | **ĐÃ LÀM** |
| [C-049 Liên hệ từ trang cửa hàng](shop/C049-contact-store.md)        | `POST /api/v1/conversations`                                                                                | **ĐÃ LÀM** |
| [C-050 Liên hệ từ trang sản phẩm](shop/C050-contact-from-product.md) | `POST /api/v1/conversations`                                                                                | **ĐÃ LÀM** |
| [C-051 Xem danh sách thông báo](shop/C051-list-notifications.md)     | `GET /api/v1/notifications`                                                                                 | **ĐÃ LÀM** |
| [C-052 Xem chi tiết thông báo](shop/C052-read-notification.md)       | `GET /api/v1/notifications/{notificationId}`<br>`POST /api/v1/notifications/{notificationId}/read`          | **ĐÃ LÀM** |
| [C-053 Đánh dấu tất cả đã đọc](shop/C053-mark-notifications-read.md) | `POST /api/v1/notifications/read-all`                                                                       | **ĐÃ LÀM** |
| [C-054 Trao đổi với chatbot](shop/C054-ask-chatbot.md)               | Không có (hoãn theo R-18; đề xuất cũ `POST /api/v1/chatbot/messages`)                                       | **HOÃN**   |

## 8. Khiếu nại và báo cáo

| Mã và chức năng                                                        | Method/path                                                         | Trạng thái |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------- |
| [C-055 Báo cáo vi phạm](shop/C055-report-violation.md)                 | `POST /api/v1/reports`                                              | **ĐÃ LÀM** |
| [C-056 Gửi khiếu nại](shop/C056-submit-complaint.md)                   | `POST /api/v1/complaints`                                           | **ĐÃ LÀM** |
| [C-057 Bổ sung thông tin yêu cầu](shop/C057-add-case-evidence.md)      | `POST /api/v1/support/cases/{caseId}/evidence`                      | **ĐÃ LÀM** |
| [C-058 Xem lịch sử, kết quả yêu cầu](shop/C058-get-support-history.md) | `GET /api/v1/support/cases`<br>`GET /api/v1/support/cases/{caseId}` | **ĐÃ LÀM** |

## 9. Ví điện tử có điều kiện

Bản dev dùng COD, VNPay sandbox và Ví Anhà. Ví trả toàn bộ đơn tiếp theo khi số dư khả dụng đủ. Nếu thiếu, người mua chọn COD hoặc VNPay. Hoàn tiền với mọi phương thức đều vào Ví Anhà (R-15); người mua theo dõi hoàn tiền trong chi tiết đơn. Người mua nạp tiền qua VNPay sandbox (`vnp_TxnRef` là mã giao dịch tiền tố `NAP`, dùng chung IPN và Return URL với thanh toán đơn). Rút tiền xác thực bằng mã PIN 6 số (sai 5 lần khóa 30 phút), nhập tài khoản nhận mỗi lần rút và được giả lập chuyển khoản thành công ngay, không chuyển tiền thật. Thanh toán đơn bằng ví cũng cần mã PIN (`walletPin`, không tính vào khóa chống ghi trùng). Quên PIN thì nhận mã xác nhận 6 số qua email tài khoản (hiệu lực 10 phút) để đặt PIN mới. Thanh toán kết hợp và liên kết ngân hàng cố định ngoài phạm vi bản dev. [Quyết định R-09](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026)

| Mã và chức năng                                               | Method/path                                                                | Trạng thái            |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------- |
| [C-059 Kích hoạt ví](shop/C059-activate-wallet.md)            | —                                                                          | **NGOÀI PHẠM VI DEV** |
| [C-060 Xem số dư, lịch sử giao dịch](shop/C060-get-wallet.md) | `GET /api/v1/wallet`<br>`GET /api/v1/wallet/transactions`                  | **ĐÃ LÀM**            |
| [C-061 Liên kết ngân hàng](shop/C061-link-bank-account.md)    | —                                                                          | **NGOÀI PHẠM VI DEV** |
| [C-062 Nạp tiền vào ví](shop/C062-deposit-wallet.md)          | `POST /api/v1/wallet/top-ups`<br>`GET /api/v1/wallet/top-ups/vnpay-return` | **ĐÃ LÀM**            |
| [C-063 Rút tiền khỏi ví](shop/C063-withdraw-wallet.md)        | `POST /api/v1/wallet/withdrawals` (giả lập chuyển khoản)                   | **ĐÃ LÀM**            |
| [C-064 Đổi PIN](shop/C064-change-wallet-pin.md)               | `PUT /api/v1/wallet/pin`                                                   | **ĐÃ LÀM**            |
| [C-065 Khôi phục PIN](shop/C065-reset-wallet-pin.md)          | `POST /api/v1/wallet/pin/recovery`<br>`POST /api/v1/wallet/pin/reset`      | **ĐÃ LÀM**            |
| [C-066 Chủ động khóa ví](shop/C066-lock-wallet.md)            | —                                                                          | **NGOÀI PHẠM VI DEV** |

## 10. Livestream

Người xem xem phiên đang phát qua WebRTC từ máy chủ MediaMTX, chọn chất lượng 720p hoặc 480p, xem sản phẩm ghim và bình luận khi đã đăng nhập. Trạng thái và lượt xem làm mới bằng polling; bình luận đẩy qua Server-Sent Events, không lưu database. Không lưu video sau buổi live. [Quyết định R-26](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026)

| Mã và chức năng                                                 | Method/path                                                                                            | Trạng thái |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| [C-067 Xem danh sách livestream](shop/C067-list-livestreams.md) | `GET /api/v1/livestreams`                                                                              | **ĐÃ LÀM** |
| [C-068 Xem livestream](shop/C068-watch-livestream.md)           | `GET /api/v1/livestreams/{streamId}`                                                                   | **ĐÃ LÀM** |
| [C-069 Bình luận livestream](shop/C069-livestream-comments.md)  | `GET /api/v1/livestreams/{streamId}/comments/stream`<br>`POST /api/v1/livestreams/{streamId}/comments` | **ĐÃ LÀM** |

## 11. Video ngắn

Khách và người mua xem video ngắn người bán đã đăng (S-051–S-054), kèm sản phẩm gắn trong video. Chỉ hiện video của gian hàng công khai và sản phẩm đang hiển thị. [Quyết định R-10](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026)

| Mã và chức năng                                                  | Method/path                          | Trạng thái |
| ---------------------------------------------------------------- | ------------------------------------ | ---------- |
| [C-070 Xem danh sách video ngắn](shop/C070-list-short-videos.md) | `GET /api/v1/short-videos`           | **ĐÃ LÀM** |
| [C-071 Xem video ngắn](shop/C071-watch-short-video.md)           | `GET /api/v1/short-videos/{videoId}` | **ĐÃ LÀM** |
