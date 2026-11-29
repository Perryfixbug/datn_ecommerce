# Seller API

Tài liệu API người bán theo [đặc tả chức năng S-001–S-070](../specs/functions.md#4-người-bán--s). Các route dùng tiền tố `/api/v1`. Path của chức năng chưa triển khai là đề xuất để chốt trước khi đưa vào TypeSpec.

Xem [đối chiếu Figma Anha và API Admin](shop-seller-alignment.md) cho yêu cầu màn hình, đề xuất tích hợp và các điểm cần review.

Các quyết định mới nhất nằm trong [biên bản review 29/11/2026](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026). Xem [điều kiện viết hợp đồng](shop-seller-api-handoff.md) để đối chiếu frontend và các mốc triển khai.

## Quy ước trạng thái

| Trạng thái            | Ý nghĩa                                                                    |
| --------------------- | -------------------------------------------------------------------------- |
| **ĐÃ LÀM**            | Có hợp đồng TypeSpec/OpenAPI và handler NestJS dùng được cho mã chức năng. |
| **CHƯA LÀM**          | Có đề xuất API, chưa có hợp đồng hoặc handler tương ứng.                   |
| **CẦN XÁC NHẬN**      | Chưa triển khai vì còn quyết định nghiệp vụ hoặc tích hợp cần chốt.        |
| **BỎ KHỎI THIẾT KẾ**  | Giữ mã để truy vết quyết định bỏ chức năng.                                |
| **NGOÀI PHẠM VI DEV** | Giữ mã cho giai đoạn sau khi có quyết định triển khai.                     |

## Tổng quan tiến độ

**23/70 mã đã triển khai.** 16 mã có đề xuất API, 24 mã cần xác nhận và 7 mã đã bỏ hoặc ngoài phạm vi dev.

| Mã          | Phạm vi                         | Đã làm | Chưa làm (đề xuất) | Cần xác nhận | Bỏ/ngoài phạm vi dev |
| ----------- | ------------------------------- | -----: | -----------------: | -----------: | -------------------: |
| S-001–S-007 | Tài khoản và hồ sơ              |      7 |                  0 |            0 |                    0 |
| S-008–S-011 | Thông tin và giao diện cửa hàng |      4 |                  0 |            0 |                    0 |
| S-012–S-019 | Sản phẩm và biến thể            |      8 |                  0 |            0 |                    0 |
| S-020–S-023 | Danh mục riêng cửa hàng         |      4 |                  0 |            0 |                    0 |
| S-024–S-031 | Đơn hàng và hoàn hàng           |      0 |                  3 |            5 |                    0 |
| S-032–S-037 | Đánh giá và nhắn tin            |      0 |                  5 |            1 |                    0 |
| S-038–S-044 | Thông báo và yêu cầu hỗ trợ     |      0 |                  7 |            0 |                    0 |
| S-045–S-051 | Doanh thu và thống kê           |      0 |                  0 |            7 |                    0 |
| S-052–S-062 | Marketing                       |      0 |                  0 |           11 |                    0 |
| S-063–S-070 | Ví điện tử có điều kiện         |      0 |                  1 |            0 |                    7 |

## Mức kiểm chứng

- S-002 và S-007 dùng chung Auth với Shop và Admin. Route `GET /api/v1/auth/me` đọc danh tính phiên và `POST /api/v1/auth/refresh` làm mới phiên. [Đối chiếu kiểm thử](seller/test-coverage.md)
- Theo quyết định hiện có, các operation Seller sẽ được bổ sung vào entrypoint TypeSpec hiện có. Controller nghiệp vụ dưới `/api/v1/seller` vẫn ở mức đề xuất. Các module Admin hiện xử lý hồ sơ gian hàng và kiểm duyệt sản phẩm ở phía nhân viên sàn. [Quy ước API](common-conventions.md#cần-chốt-trước-khi-triển-khai) · [Admin API](admin-api.md)

## Quy ước thiết kế

- Lấy tài khoản và vai trò từ phiên. Backend kiểm tra quyền trên từng gian hàng, sản phẩm, dòng đơn, hội thoại, hồ sơ và ví có liên quan. Quyền trước và sau khi duyệt hồ sơ cần chốt.
- Dùng [quy ước API chung](common-conventions.md) làm cơ sở cho ID, tiền, thời gian, phân trang và lỗi. Các thao tác sửa tồn kho, xử lý đơn, hoàn tiền và ghi nhận giao dịch cần kiểm soát cập nhật đồng thời và retry.
- Đơn nhiều gian hàng, duyệt lại sản phẩm, công thức báo cáo, phạm vi ví và provider còn phụ thuộc các quyết định trong [đặc tả nghiệp vụ](../specs/functions.md#6-nội-dung-cần-xác-nhận).

## 1. Tài khoản và hồ sơ

| Mã và chức năng                                                 | Method/path                                                                               | Trạng thái |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------- |
| [S-001 Đăng ký người bán](seller/S001-register-seller.md)       | `POST /api/v1/seller/auth/register`                                                       | **ĐÃ LÀM** |
| [S-002 Đăng nhập](seller/S002-login.md)                         | `POST /api/v1/auth/login`                                                                 | **ĐÃ LÀM** |
| [S-003 Gửi hồ sơ cửa hàng](seller/S003-submit-store-profile.md) | `POST /api/v1/seller/stores/{storeId}/submission`                                         | **ĐÃ LÀM** |
| [S-004 Cập nhật tài khoản](seller/S004-update-account.md)       | `GET /api/v1/seller/me`<br>`PATCH /api/v1/seller/me`                                      | **ĐÃ LÀM** |
| [S-005 Đổi mật khẩu](seller/S005-change-password.md)            | `POST /api/v1/seller/me/password`                                                         | **ĐÃ LÀM** |
| [S-006 Khôi phục mật khẩu](seller/S006-recover-password.md)     | `POST /api/v1/seller/auth/password-recovery`<br>`POST /api/v1/seller/auth/password-reset` | **ĐÃ LÀM** |
| [S-007 Đăng xuất](seller/S007-logout.md)                        | `POST /api/v1/auth/logout`                                                                | **ĐÃ LÀM** |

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

| Mã và chức năng                                            | Method/path                                                                                                    | Trạng thái       |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------- |
| [S-024 Xem danh sách đơn](seller/S024-list-orders.md)      | `GET /api/v1/seller/stores/{storeId}/orders`                                                                   | **CHƯA LÀM**     |
| [S-025 Xem chi tiết đơn](seller/S025-get-order.md)         | `GET /api/v1/seller/stores/{storeId}/orders/{orderId}`                                                         | **CHƯA LÀM**     |
| [S-026 Xác nhận đơn](seller/S026-confirm-order.md)         | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/confirmation`                                           | **CẦN XÁC NHẬN** |
| [S-027 Từ chối đơn](seller/S027-reject-order.md)           | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/rejection`                                              | **CẦN XÁC NHẬN** |
| [S-028 Cập nhật giao hàng](seller/S028-update-shipping.md) | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/shipment-status`                                        | **CẦN XÁC NHẬN** |
| [S-029 Xem yêu cầu hoàn hàng](seller/S029-list-returns.md) | `GET /api/v1/seller/stores/{storeId}/returns`<br>`GET /api/v1/seller/stores/{storeId}/orders/{orderId}/return` | **CHƯA LÀM**     |
| [S-030 Chấp nhận hoàn hàng](seller/S030-accept-return.md)  | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/acceptance`                                      | **CẦN XÁC NHẬN** |
| [S-031 Kháng cáo hoàn hàng](seller/S031-appeal-return.md)  | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/appeal`                                          | **CẦN XÁC NHẬN** |

## 6. Đánh giá và nhắn tin

| Mã và chức năng                                                       | Method/path                                                                                                               | Trạng thái       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| [S-032 Xem đánh giá](seller/S032-list-reviews.md)                     | `GET /api/v1/seller/reviews`                                                                                              | **CHƯA LÀM**     |
| [S-033 Phản hồi đánh giá](seller/S033-reply-to-review.md)             | `POST /api/v1/seller/reviews/{reviewId}/reply`                                                                            | **CHƯA LÀM**     |
| [S-034 Xem danh sách trò chuyện](seller/S034-list-conversations.md)   | `GET /api/v1/seller/conversations`                                                                                        | **CHƯA LÀM**     |
| [S-035 Xem nội dung trò chuyện](seller/S035-list-messages.md)         | `GET /api/v1/seller/conversations/{conversationId}/messages`<br>`POST /api/v1/seller/conversations/{conversationId}/read` | **CHƯA LÀM**     |
| [S-036 Gửi tin nhắn](seller/S036-send-message.md)                     | `POST /api/v1/seller/conversations/{conversationId}/messages`                                                             | **CHƯA LÀM**     |
| [S-037 Cấu hình trả lời tự động](seller/S037-configure-auto-reply.md) | `PUT /api/v1/seller/store/auto-reply`                                                                                     | **CẦN XÁC NHẬN** |

## 7. Thông báo và yêu cầu hỗ trợ

| Mã và chức năng                                                          | Method/path                                                                                                      | Trạng thái   |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| [S-038 Xem danh sách thông báo](seller/S038-list-notifications.md)       | `GET /api/v1/seller/notifications`                                                                               | **CHƯA LÀM** |
| [S-039 Xem chi tiết thông báo](seller/S039-read-notification.md)         | `GET /api/v1/seller/notifications/{notificationId}`<br>`POST /api/v1/seller/notifications/{notificationId}/read` | **CHƯA LÀM** |
| [S-040 Đánh dấu tất cả đã đọc](seller/S040-mark-notifications-read.md)   | `POST /api/v1/seller/notifications/read-all`                                                                     | **CHƯA LÀM** |
| [S-041 Báo cáo vi phạm](seller/S041-report-violation.md)                 | `POST /api/v1/seller/reports`                                                                                    | **CHƯA LÀM** |
| [S-042 Gửi khiếu nại](seller/S042-submit-complaint.md)                   | `POST /api/v1/seller/complaints`                                                                                 | **CHƯA LÀM** |
| [S-043 Bổ sung thông tin yêu cầu](seller/S043-add-case-evidence.md)      | `POST /api/v1/seller/cases/{caseId}/evidence`                                                                    | **CHƯA LÀM** |
| [S-044 Xem lịch sử, kết quả yêu cầu](seller/S044-get-support-history.md) | `GET /api/v1/seller/cases`<br>`GET /api/v1/seller/cases/{caseId}`                                                | **CHƯA LÀM** |

## 8. Doanh thu và thống kê

| Mã và chức năng                                                         | Method/path                                                                                                                                                             | Trạng thái       |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| [S-045 Xem tổng quan kinh doanh](seller/S045-get-analytics-overview.md) | `GET /api/v1/seller/analytics/overview`                                                                                                                                 | **CẦN XÁC NHẬN** |
| [S-046 Xem tài chính](seller/S046-get-financial-analytics.md)           | `GET /api/v1/seller/analytics/finance`                                                                                                                                  | **CẦN XÁC NHẬN** |
| [S-047 Xem vận hành](seller/S047-get-operations-analytics.md)           | `GET /api/v1/seller/analytics/operations`                                                                                                                               | **CẦN XÁC NHẬN** |
| [S-048 Xem tăng trưởng](seller/S048-get-growth-analytics.md)            | `GET /api/v1/seller/analytics/growth`                                                                                                                                   | **CẦN XÁC NHẬN** |
| [S-049 Lọc báo cáo theo thời gian](seller/S049-filter-analytics.md)     | `GET /api/v1/seller/analytics/overview`<br>`GET /api/v1/seller/analytics/finance`<br>`GET /api/v1/seller/analytics/operations`<br>`GET /api/v1/seller/analytics/growth` | **CẦN XÁC NHẬN** |
| [S-050 Xem top sản phẩm](seller/S050-get-top-products.md)               | `GET /api/v1/seller/analytics/top-products`                                                                                                                             | **CẦN XÁC NHẬN** |
| [S-051 Xuất báo cáo Excel](seller/S051-export-analytics.md)             | `POST /api/v1/seller/analytics/export`                                                                                                                                  | **CẦN XÁC NHẬN** |

## 9. Marketing

| Mã và chức năng                                                                   | Method/path                                                                                                                                                      | Trạng thái       |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| [S-052 Tạo voucher](seller/S052-create-voucher.md)                                | `POST /api/v1/seller/stores/{storeId}/vouchers`                                                                                                                  | **CẦN XÁC NHẬN** |
| [S-053 Cập nhật voucher](seller/S053-update-voucher.md)                           | `PATCH /api/v1/seller/stores/{storeId}/vouchers/{voucherId}`                                                                                                     | **CẦN XÁC NHẬN** |
| [S-054 Kết thúc voucher](seller/S054-end-voucher.md)                              | `POST /api/v1/seller/stores/{storeId}/vouchers/{voucherId}/end`                                                                                                  | **CẦN XÁC NHẬN** |
| [S-055 Thiết lập, bắt đầu livestream](seller/S055-start-livestream.md)            | `POST /api/v1/seller/stores/{storeId}/livestreams`<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/start`                                        | **CẦN XÁC NHẬN** |
| [S-056 Gắn sản phẩm livestream](seller/S056-pin-livestream-products.md)           | `PUT /api/v1/seller/stores/{storeId}/livestreams/{streamId}/products`                                                                                            | **CẦN XÁC NHẬN** |
| [S-057 Quản lý bình luận livestream](seller/S057-moderate-livestream-comments.md) | `GET /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments`<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments/{commentId}/hide` | **CẦN XÁC NHẬN** |
| [S-058 Kết thúc livestream](seller/S058-end-livestream.md)                        | `POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/end`                                                                                                | **CẦN XÁC NHẬN** |
| [S-059 Đăng video ngắn](seller/S059-create-post.md)                               | `POST /api/v1/seller/stores/{storeId}/short-videos`                                                                                                              | **CẦN XÁC NHẬN** |
| [S-060 Cập nhật video ngắn](seller/S060-update-post.md)                           | `PATCH /api/v1/seller/stores/{storeId}/short-videos/{videoId}`                                                                                                   | **CẦN XÁC NHẬN** |
| [S-061 Gỡ video ngắn](seller/S061-delete-post.md)                                 | `DELETE /api/v1/seller/stores/{storeId}/short-videos/{videoId}`                                                                                                  | **CẦN XÁC NHẬN** |
| [S-062 Xem hiệu quả marketing](seller/S062-get-marketing-analytics.md)            | `GET /api/v1/seller/marketing/analytics`                                                                                                                         | **CẦN XÁC NHẬN** |

## 10. Ví điện tử có điều kiện

Bản dev chỉ mở S-064 ở chế độ xem số dư khả dụng, tiền tạm giữ và lịch sử đối soát. S-063 và S-065–S-070 nằm ngoài phạm vi dev. [Quyết định R-09](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026)

| Mã và chức năng                                                 | Method/path                                                             | Trạng thái            |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------- |
| [S-063 Kích hoạt ví](seller/S063-activate-wallet.md)            | —                                                                       | **NGOÀI PHẠM VI DEV** |
| [S-064 Xem số dư, lịch sử giao dịch](seller/S064-get-wallet.md) | `GET /api/v1/seller/wallet`<br>`GET /api/v1/seller/wallet/transactions` | **CHƯA LÀM**          |
| [S-065 Liên kết ngân hàng](seller/S065-link-bank-account.md)    | —                                                                       | **NGOÀI PHẠM VI DEV** |
| [S-066 Nạp tiền](seller/S066-deposit-wallet.md)                 | —                                                                       | **NGOÀI PHẠM VI DEV** |
| [S-067 Rút tiền](seller/S067-withdraw-wallet.md)                | —                                                                       | **NGOÀI PHẠM VI DEV** |
| [S-068 Đổi PIN](seller/S068-change-wallet-pin.md)               | —                                                                       | **NGOÀI PHẠM VI DEV** |
| [S-069 Khôi phục PIN](seller/S069-reset-wallet-pin.md)          | —                                                                       | **NGOÀI PHẠM VI DEV** |
| [S-070 Chủ động khóa ví](seller/S070-lock-wallet.md)            | —                                                                       | **NGOÀI PHẠM VI DEV** |
