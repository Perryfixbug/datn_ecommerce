# Seller API

Tài liệu API người bán theo [đặc tả chức năng S-001–S-070](../specs/functions.md#4-người-bán--s). Các route dùng tiền tố `/api/v1`. Method/path trong bảng lấy theo hợp đồng TypeSpec trong `packages/api-spec/typespec/seller-*.tsp`; mã hoãn hoặc bỏ chỉ giữ đề xuất cũ để truy vết.

Xem [đối chiếu Figma Anha và API Admin](shop-seller-alignment.md) cho yêu cầu màn hình, đề xuất tích hợp và các điểm cần review.

Các quyết định mới nhất nằm trong [biên bản review 29/11/2026](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026). Xem [điều kiện viết hợp đồng](shop-seller-api-handoff.md) để đối chiếu frontend và các mốc triển khai.

## Quy ước trạng thái

| Trạng thái            | Ý nghĩa                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| **ĐÃ LÀM**            | Có hợp đồng TypeSpec/OpenAPI, handler NestJS và kiểm thử dùng được cho mã chức năng.                    |
| **CÓ HỢP ĐỒNG**       | Đã có TypeSpec/OpenAPI dùng được cho mã chức năng, chưa ghi nhận handler hoặc kiểm thử riêng cho mã đó. |
| **CHƯA LÀM**          | Có đề xuất API, chưa có hợp đồng hoặc handler tương ứng.                                                |
| **CẦN XÁC NHẬN**      | Chưa triển khai vì còn quyết định nghiệp vụ hoặc tích hợp cần chốt.                                     |
| **HOÃN**              | Đã quyết định lùi sang giai đoạn sau; không có operation TypeSpec.                                      |
| **BỎ KHỎI THIẾT KẾ**  | Giữ mã để truy vết quyết định bỏ chức năng.                                                             |
| **NGOÀI PHẠM VI DEV** | Giữ mã cho giai đoạn sau khi có quyết định triển khai.                                                  |

## Tổng quan tiến độ

**60/70 mã đã triển khai.** Có 3 mã bỏ khỏi thiết kế (S-041, S-042, S-053) và 7 mã ví ngoài phạm vi dev. Không còn mã ở trạng thái **CHƯA LÀM**, **CÓ HỢP ĐỒNG** hoặc **CẦN XÁC NHẬN**.

| Mã          | Phạm vi                         | Đã làm | Có hợp đồng | Cần xác nhận | Hoãn | Bỏ/ngoài phạm vi dev |
| ----------- | ------------------------------- | -----: | ----------: | -----------: | ---: | -------------------: |
| S-001–S-007 | Tài khoản và hồ sơ              |      7 |           0 |            0 |    0 |                    0 |
| S-008–S-011 | Thông tin và giao diện cửa hàng |      4 |           0 |            0 |    0 |                    0 |
| S-012–S-019 | Sản phẩm và biến thể            |      8 |           0 |            0 |    0 |                    0 |
| S-020–S-023 | Danh mục riêng cửa hàng         |      4 |           0 |            0 |    0 |                    0 |
| S-024–S-031 | Đơn hàng và hoàn hàng           |      8 |           0 |            0 |    0 |                    0 |
| S-032–S-037 | Đánh giá và nhắn tin            |      6 |           0 |            0 |    0 |                    0 |
| S-038–S-044 | Thông báo và yêu cầu hỗ trợ     |      5 |           0 |            0 |    0 |                    2 |
| S-045–S-051 | Doanh thu và thống kê           |      7 |           0 |            0 |    0 |                    0 |
| S-052–S-062 | Marketing                       |      6 |           0 |            0 |    4 |                    1 |
| S-063–S-070 | Ví điện tử có điều kiện         |      4 |           0 |            0 |    0 |                    4 |

Điểm nghiệp vụ còn mở ảnh hưởng Seller: tỷ lệ phí sàn khi giải ngân (R-22; thực nhận đã trừ phí sàn, không có giao dịch phí riêng), cơ chế đếm thời gian cho các mốc tự chuyển trạng thái (R-13). Livestream dùng MediaMTX tự vận hành (R-26).

## Mức kiểm chứng

- S-002 và S-007 dùng chung Auth với Shop và Admin. Route `GET /api/v1/auth/me` đọc danh tính phiên và `POST /api/v1/auth/refresh` làm mới phiên. [Đối chiếu kiểm thử](seller/test-coverage.md)
- Operation Seller nằm trong entrypoint Shop và sinh vào [OpenAPI Shop](../../packages/api-spec/generated/shop-openapi.yaml). Nghiệp vụ theo gian hàng dùng `/api/v1/seller/stores/{storeId}/…` và kiểm tra sở hữu theo request (R-07); thông báo và ví ở cấp tài khoản dùng `/api/v1/seller/notifications` và `/api/v1/seller/wallet`. Các module Admin xử lý hồ sơ gian hàng, khóa sản phẩm và phân xử tranh chấp ở phía nhân viên sàn. [Quy ước API](common-conventions.md#cần-chốt-trước-khi-triển-khai) · [Admin API](admin-api.md)

## Quy ước thiết kế

- Lấy tài khoản và vai trò từ phiên. Backend kiểm tra quyền trên từng gian hàng, sản phẩm, dòng đơn, hội thoại, hồ sơ và ví có liên quan.
- Dùng [quy ước API chung](common-conventions.md) làm cơ sở cho ID, tiền, thời gian, phân trang và lỗi. Các thao tác sửa tồn kho, xử lý đơn, hoàn tiền và ghi nhận giao dịch kiểm soát cập nhật đồng thời và gọi lặp.
- Người bán không kháng cáo hoàn hàng; từ chối hoàn (S-031) tự mở tranh chấp cho sàn phân xử (R-24). Người bán không gửi báo cáo hoặc khiếu nại (S-041, S-042 bỏ); chỉ bổ sung bằng chứng và xem tranh chấp hoàn hàng.

## 1. Tài khoản và hồ sơ

| Mã và chức năng                                                                                                    | Method/path                                                                                                                                                   | Trạng thái |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [S-001 Đăng ký người bán](seller/S001-register-seller.md)                                                          | `POST /api/v1/seller/auth/register`                                                                                                                           | **ĐÃ LÀM** |
| [S-002 Đăng nhập](seller/S002-login.md)                                                                            | `POST /api/v1/auth/login`                                                                                                                                     | **ĐÃ LÀM** |
| [S-003 Gửi hồ sơ cửa hàng](seller/S003-submit-store-profile.md), [đăng ký cửa hàng](seller/S003-register-store.md) | `POST /api/v1/seller/stores`<br>`GET /api/v1/seller/owner-profile`<br>`PUT /api/v1/seller/owner-profile`<br>`POST /api/v1/seller/stores/{storeId}/submission` | **ĐÃ LÀM** |
| [S-004 Cập nhật tài khoản](seller/S004-update-account.md)                                                          | `GET /api/v1/seller/me`<br>`PATCH /api/v1/seller/me`                                                                                                          | **ĐÃ LÀM** |
| [S-005 Đổi mật khẩu](seller/S005-change-password.md)                                                               | `POST /api/v1/seller/me/password`                                                                                                                             | **ĐÃ LÀM** |
| [S-006 Khôi phục mật khẩu](seller/S006-recover-password.md)                                                        | `POST /api/v1/seller/auth/password-recovery`<br>`POST /api/v1/seller/auth/password-reset`                                                                     | **ĐÃ LÀM** |
| [S-007 Đăng xuất](seller/S007-logout.md)                                                                           | `POST /api/v1/auth/logout`                                                                                                                                    | **ĐÃ LÀM** |

## 2. Thông tin và giao diện cửa hàng

| Mã và chức năng                                                            | Method/path                                                                                            | Trạng thái |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| [S-008 Xem thông tin cửa hàng](seller/S008-get-store.md)                   | `GET /api/v1/seller/stores`<br>`GET /api/v1/seller/stores/{storeId}`                                   | **ĐÃ LÀM** |
| [S-009 Cập nhật thông tin cửa hàng](seller/S009-update-store.md)           | `PATCH /api/v1/seller/stores/{storeId}`                                                                | **ĐÃ LÀM** |
| [S-010 Trang trí cửa hàng](seller/S010-decorate-store.md)                  | `GET /api/v1/seller/stores/{storeId}/appearance`<br>`PATCH /api/v1/seller/stores/{storeId}/appearance` | **ĐÃ LÀM** |
| [S-011 Cập nhật danh mục hiển thị](seller/S011-set-featured-categories.md) | `PATCH /api/v1/seller/stores/{storeId}/appearance/categories`                                          | **ĐÃ LÀM** |

## 3. Sản phẩm và biến thể

| Mã và chức năng                                                | Method/path                                                                                                  | Trạng thái |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| [S-012 Xem danh sách sản phẩm](seller/S012-list-products.md)   | `GET /api/v1/seller/stores/{storeId}/products`<br>`GET /api/v1/seller/stores/{storeId}/products/{productId}` | **ĐÃ LÀM** |
| [S-013 Thêm sản phẩm](seller/S013-create-product.md)           | `POST /api/v1/seller/stores/{storeId}/products`                                                              | **ĐÃ LÀM** |
| [S-014 Cập nhật sản phẩm](seller/S014-update-product.md)       | `PATCH /api/v1/seller/stores/{storeId}/products/{productId}`                                                 | **ĐÃ LÀM** |
| [S-015 Xóa sản phẩm](seller/S015-delete-product.md)            | `DELETE /api/v1/seller/stores/{storeId}/products/{productId}`                                                | **ĐÃ LÀM** |
| [S-016 Thêm biến thể](seller/S016-create-variant.md)           | `POST /api/v1/seller/stores/{storeId}/products/{productId}/variants`                                         | **ĐÃ LÀM** |
| [S-017 Cập nhật giá và tồn kho](seller/S017-update-variant.md) | `PATCH /api/v1/seller/stores/{storeId}/products/{productId}/variants/{variantId}`                            | **ĐÃ LÀM** |
| [S-018 Thiết lập giá sỉ](seller/S018-set-wholesale-pricing.md) | `PUT /api/v1/seller/stores/{storeId}/products/{productId}/wholesale-prices`                                  | **ĐÃ LÀM** |
| [S-019 Xóa biến thể](seller/S019-delete-variant.md)            | `DELETE /api/v1/seller/stores/{storeId}/products/{productId}/variants/{variantId}`                           | **ĐÃ LÀM** |

## 4. Danh mục riêng cửa hàng

| Mã và chức năng                                       | Method/path                                                              | Trạng thái |
| ----------------------------------------------------- | ------------------------------------------------------------------------ | ---------- |
| [S-020 Xem danh mục](seller/S020-list-categories.md)  | `GET /api/v1/seller/stores/{storeId}/catalog/categories`                 | **ĐÃ LÀM** |
| [S-021 Thêm danh mục](seller/S021-create-category.md) | `POST /api/v1/seller/stores/{storeId}/catalog/categories`                | **ĐÃ LÀM** |
| [S-022 Sửa danh mục](seller/S022-update-category.md)  | `PATCH /api/v1/seller/stores/{storeId}/catalog/categories/{categoryId}`  | **ĐÃ LÀM** |
| [S-023 Xóa danh mục](seller/S023-delete-category.md)  | `DELETE /api/v1/seller/stores/{storeId}/catalog/categories/{categoryId}` | **ĐÃ LÀM** |

## 5. Đơn hàng và hoàn hàng

| Mã và chức năng                                            | Method/path                                                                                                                                         | Trạng thái |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [S-024 Xem danh sách đơn](seller/S024-list-orders.md)      | `GET /api/v1/seller/stores/{storeId}/orders`                                                                                                        | **ĐÃ LÀM** |
| [S-025 Xem chi tiết đơn](seller/S025-get-order.md)         | `GET /api/v1/seller/stores/{storeId}/orders/{orderId}`                                                                                              | **ĐÃ LÀM** |
| [S-026 Xác nhận đơn](seller/S026-confirm-order.md)         | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/confirmation`                                                                                | **ĐÃ LÀM** |
| [S-027 Từ chối đơn](seller/S027-reject-order.md)           | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/rejection`                                                                                   | **ĐÃ LÀM** |
| [S-028 Cập nhật giao hàng](seller/S028-update-shipping.md) | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/shipment-status`                                                                             | **ĐÃ LÀM** |
| [S-029 Xem yêu cầu hoàn hàng](seller/S029-list-returns.md) | `GET /api/v1/seller/stores/{storeId}/returns`<br>`GET /api/v1/seller/stores/{storeId}/orders/{orderId}/return`                                      | **ĐÃ LÀM** |
| [S-030 Chấp nhận hoàn hàng](seller/S030-accept-return.md)  | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/acceptance`<br>`POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/receipt` | **ĐÃ LÀM** |
| [S-031 Từ chối hoàn hàng](seller/S031-appeal-return.md)    | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/refusal`                                                                              | **ĐÃ LÀM** |

## 6. Đánh giá và nhắn tin

| Mã và chức năng                                                       | Method/path                                                                                                                                                 | Trạng thái |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [S-032 Xem đánh giá](seller/S032-list-reviews.md)                     | `GET /api/v1/seller/stores/{storeId}/reviews`                                                                                                               | **ĐÃ LÀM** |
| [S-033 Phản hồi đánh giá](seller/S033-reply-to-review.md)             | `POST /api/v1/seller/stores/{storeId}/reviews/{reviewId}/reply`                                                                                             | **ĐÃ LÀM** |
| [S-034 Xem danh sách trò chuyện](seller/S034-list-conversations.md)   | `GET /api/v1/seller/stores/{storeId}/conversations`                                                                                                         | **ĐÃ LÀM** |
| [S-035 Xem nội dung trò chuyện](seller/S035-list-messages.md)         | `GET /api/v1/seller/stores/{storeId}/conversations/{conversationId}/messages`<br>`POST /api/v1/seller/stores/{storeId}/conversations/{conversationId}/read` | **ĐÃ LÀM** |
| [S-036 Gửi tin nhắn](seller/S036-send-message.md)                     | `POST /api/v1/seller/stores/{storeId}/conversations/{conversationId}/messages`                                                                              | **ĐÃ LÀM** |
| [S-037 Cấu hình trả lời tự động](seller/S037-configure-auto-reply.md) | `GET /api/v1/seller/stores/{storeId}/auto-reply`<br>`PUT /api/v1/seller/stores/{storeId}/auto-reply`                                                        | **ĐÃ LÀM** |

## 7. Thông báo và yêu cầu hỗ trợ

| Mã và chức năng                                                          | Method/path                                                                                                      | Trạng thái           |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | -------------------- |
| [S-038 Xem danh sách thông báo](seller/S038-list-notifications.md)       | `GET /api/v1/seller/notifications`                                                                               | **ĐÃ LÀM**           |
| [S-039 Xem chi tiết thông báo](seller/S039-read-notification.md)         | `GET /api/v1/seller/notifications/{notificationId}`<br>`POST /api/v1/seller/notifications/{notificationId}/read` | **ĐÃ LÀM**           |
| [S-040 Đánh dấu tất cả đã đọc](seller/S040-mark-notifications-read.md)   | `POST /api/v1/seller/notifications/read-all`                                                                     | **ĐÃ LÀM**           |
| [S-041 Báo cáo vi phạm](seller/S041-report-violation.md)                 | Không có (đề xuất cũ `POST /api/v1/seller/reports`)                                                              | **BỎ KHỎI THIẾT KẾ** |
| [S-042 Gửi khiếu nại](seller/S042-submit-complaint.md)                   | Không có (đề xuất cũ `POST /api/v1/seller/complaints`)                                                           | **BỎ KHỎI THIẾT KẾ** |
| [S-043 Bổ sung thông tin yêu cầu](seller/S043-add-case-evidence.md)      | `POST /api/v1/seller/stores/{storeId}/cases/{caseId}/evidence`                                                   | **ĐÃ LÀM**           |
| [S-044 Xem lịch sử, kết quả yêu cầu](seller/S044-get-support-history.md) | `GET /api/v1/seller/stores/{storeId}/cases`<br>`GET /api/v1/seller/stores/{storeId}/cases/{caseId}`              | **ĐÃ LÀM**           |

## 8. Doanh thu và thống kê

| Mã và chức năng                                                         | Method/path                                                                                                                                                                                   | Trạng thái |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [S-045 Xem tổng quan kinh doanh](seller/S045-get-analytics-overview.md) | `GET /api/v1/seller/stores/{storeId}/analytics/overview`                                                                                                                                      | **ĐÃ LÀM** |
| [S-046 Xem tài chính](seller/S046-get-financial-analytics.md)           | `GET /api/v1/seller/stores/{storeId}/analytics/finance`                                                                                                                                       | **ĐÃ LÀM** |
| [S-047 Xem vận hành](seller/S047-get-operations-analytics.md)           | `GET /api/v1/seller/stores/{storeId}/analytics/operations`                                                                                                                                    | **ĐÃ LÀM** |
| [S-048 Xem tăng trưởng](seller/S048-get-growth-analytics.md)            | `GET /api/v1/seller/stores/{storeId}/analytics/growth`                                                                                                                                        | **ĐÃ LÀM** |
| [S-049 Lọc báo cáo theo thời gian](seller/S049-filter-analytics.md)     | Query kỳ dùng chung cho `GET /api/v1/seller/stores/{storeId}/analytics/{overview,finance,operations,growth,top-products,export}` và `GET /api/v1/seller/stores/{storeId}/marketing/analytics` | **ĐÃ LÀM** |
| [S-050 Xem top sản phẩm](seller/S050-get-top-products.md)               | `GET /api/v1/seller/stores/{storeId}/analytics/top-products`                                                                                                                                  | **ĐÃ LÀM** |
| [S-051 Xuất báo cáo Excel](seller/S051-export-analytics.md)             | `GET /api/v1/seller/stores/{storeId}/analytics/export`                                                                                                                                        | **ĐÃ LÀM** |

## 9. Marketing

| Mã và chức năng                                                                   | Method/path                                                                                                                                                               | Trạng thái           |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [S-052 Tạo voucher](seller/S052-create-voucher.md)                                | `POST /api/v1/seller/stores/{storeId}/vouchers`<br>`GET /api/v1/seller/stores/{storeId}/vouchers`<br>`GET /api/v1/seller/stores/{storeId}/vouchers/{voucherId}`           | **ĐÃ LÀM**           |
| [S-053 Cập nhật voucher](seller/S053-update-voucher.md)                           | Không có (bỏ theo R-21: kết thúc rồi tạo voucher mới)                                                                                                                     | **BỎ KHỎI THIẾT KẾ** |
| [S-054 Kết thúc voucher](seller/S054-end-voucher.md)                              | `POST /api/v1/seller/stores/{storeId}/vouchers/{voucherId}/end`                                                                                                           | **ĐÃ LÀM**           |
| [S-055 Thiết lập, bắt đầu livestream](seller/S055-start-livestream.md)            | `POST /api/v1/seller/stores/{storeId}/livestreams`<br>`GET …/livestreams/{streamId}/ingest`<br>`POST …/livestreams/{streamId}/start`                                      | **ĐÃ LÀM**           |
| [S-056 Gắn sản phẩm livestream](seller/S056-pin-livestream-products.md)           | `PUT /api/v1/seller/stores/{storeId}/livestreams/{streamId}/products`                                                                                                     | **ĐÃ LÀM**           |
| [S-057 Quản lý bình luận livestream](seller/S057-moderate-livestream-comments.md) | `GET …/livestreams/{streamId}/comments`<br>`POST …/comments/{commentId}/hide`                                                                                             | **ĐÃ LÀM**           |
| [S-058 Kết thúc livestream](seller/S058-end-livestream.md)                        | `POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/end`                                                                                                         | **ĐÃ LÀM**           |
| [S-059 Đăng video ngắn](seller/S059-create-post.md)                               | `POST /api/v1/seller/stores/{storeId}/short-videos`<br>`GET /api/v1/seller/stores/{storeId}/short-videos`<br>`GET /api/v1/seller/stores/{storeId}/short-videos/{videoId}` | **ĐÃ LÀM**           |
| [S-060 Cập nhật video ngắn](seller/S060-update-post.md)                           | `PATCH /api/v1/seller/stores/{storeId}/short-videos/{videoId}`                                                                                                            | **ĐÃ LÀM**           |
| [S-061 Gỡ video ngắn](seller/S061-delete-post.md)                                 | `DELETE /api/v1/seller/stores/{storeId}/short-videos/{videoId}`                                                                                                           | **ĐÃ LÀM**           |
| [S-062 Xem hiệu quả marketing](seller/S062-get-marketing-analytics.md)            | `GET /api/v1/seller/stores/{storeId}/marketing/analytics`                                                                                                                 | **ĐÃ LÀM**           |

## 10. Ví điện tử có điều kiện

Bản dev mở S-064 (số dư khả dụng, tiền tạm giữ và lịch sử đối soát; chưa có ví thì trả số dư 0, R-22), S-067 rút số dư khả dụng, S-068 đặt/đổi mã PIN và S-069 khôi phục PIN qua mã email. Rút tiền xác thực bằng PIN 6 số, nhập tài khoản nhận mỗi lần rút và được giả lập chuyển khoản thành công ngay; tiền tạm giữ không rút được. S-063, S-065, S-066 và S-070 nằm ngoài phạm vi dev. [Quyết định R-09](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026)

| Mã và chức năng                                                 | Method/path                                                                         | Trạng thái            |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------- |
| [S-063 Kích hoạt ví](seller/S063-activate-wallet.md)            | —                                                                                   | **NGOÀI PHẠM VI DEV** |
| [S-064 Xem số dư, lịch sử giao dịch](seller/S064-get-wallet.md) | `GET /api/v1/seller/wallet`<br>`GET /api/v1/seller/wallet/transactions`             | **ĐÃ LÀM**            |
| [S-065 Liên kết ngân hàng](seller/S065-link-bank-account.md)    | —                                                                                   | **NGOÀI PHẠM VI DEV** |
| [S-066 Nạp tiền](seller/S066-deposit-wallet.md)                 | —                                                                                   | **NGOÀI PHẠM VI DEV** |
| [S-067 Rút tiền](seller/S067-withdraw-wallet.md)                | `POST /api/v1/seller/wallet/withdrawals` (giả lập chuyển khoản)                     | **ĐÃ LÀM**            |
| [S-068 Đổi PIN](seller/S068-change-wallet-pin.md)               | `PUT /api/v1/seller/wallet/pin`                                                     | **ĐÃ LÀM**            |
| [S-069 Khôi phục PIN](seller/S069-reset-wallet-pin.md)          | `POST /api/v1/seller/wallet/pin/recovery`<br>`POST /api/v1/seller/wallet/pin/reset` | **ĐÃ LÀM**            |
| [S-070 Chủ động khóa ví](seller/S070-lock-wallet.md)            | —                                                                                   | **NGOÀI PHẠM VI DEV** |
