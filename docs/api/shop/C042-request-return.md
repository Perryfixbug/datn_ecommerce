# C-042 Gửi yêu cầu hoàn hàng

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Xem [TypeSpec](../../../packages/api-spec/typespec/shop-orders.tsp) và [mô hình dùng chung](../../../packages/api-spec/typespec/order-common.tsp).

| Trường                     | Nội dung                                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-042](../../specs/functions.md#L181)                                                                                  |
| Tham chiếu nghiệp vụ       | U9; 1.57                                                                                                                |
| Actor                      | Người mua                                                                                                               |
| Method/path                | `POST /api/v1/orders/{orderId}/stores/{storeId}/return`                                                                 |
| Operation                  | `BuyerOrders.requestBuyerReturn`                                                                                        |
| Xác thực và quyền truy cập | Bearer access token, vai trò `NguoiMua`. Người mua lấy từ phiên; đơn chính phải thuộc người mua trước khi đọc đơn shop. |
| Idempotency/transaction    | Một phiếu cho mỗi đơn shop (khóa chính `orderId`, `storeId`). Gọi lặp khi đã có phiếu trả `409 RETURN_ALREADY_EXISTS`.  |

### Request

- Path `orderId`, `storeId`.
- Body `ReturnRequestInput`:
  - `reason` 1–200 ký tự; `description` 1–2000 ký tự.
  - `returnShippingFeeBearer`: `NguoiBan` (lỗi của shop: hàng lỗi, sai mô tả) hoặc `NguoiMua` (đổi ý). Chỉ ghi nhận bên chịu phí gửi trả, không có số tiền.
  - `evidenceUrls` 1–6 `EvidenceUrl` (https tuyệt đối hoặc đường dẫn nội bộ `/...`, ≤ 500 ký tự). File tải lên Cloudinary qua `POST /api/v1/uploads/signature` (purpose `evidence`), xem [hướng dẫn](../../guides/media-uploads.md).

### Response thành công

- `201` `ReturnDetail`: `status = ChoNguoiBan`, `requestedAt`, `sellerResponseDeadlineAt = requestedAt + 3 ngày`, `requestedAmount` = toàn bộ khoản đã thu của đơn shop, `returnShippingFeeBearer`; `acceptedAt`, `buyerShipDeadlineAt`, `shippedBackAt`, `receivedBackAt` là `null`.

### Lỗi

- `401`: thiếu, sai hoặc hết hạn access token.
- `403 FORBIDDEN`: phiên không có vai trò người mua.
- `404 NOT_FOUND`: đơn không tồn tại hoặc không thuộc người mua (không phân biệt để tránh dò ID).
- `400 VALIDATION_ERROR`: thiếu trường, quá độ dài, quá 6 URL, URL sai định dạng hoặc `returnShippingFeeBearer` ngoài miền.
- `409 ORDER_STATUS_CONFLICT`: đơn không ở `DaGiao` (gồm đơn đã `DaNhan` do người mua bấm Đã nhận hoặc hệ thống tự chuyển).
- `409 RETURN_WINDOW_EXPIRED`: quá `returnDeadlineAt`.
- `409 RETURN_ALREADY_EXISTS`: đơn shop đã có phiếu.

### Quy tắc nghiệp vụ

- R-19 (thay R-14): chỉ yêu cầu khi đơn shop **`DaGiao`** và trước `returnDeadlineAt = deliveredAt + 7 ngày`. Đơn `DaNhan` không còn quyền hoàn. Thay mốc 15 ngày trong `functions.md`.
- Đơn shop chuyển `DangHoanHang`, dừng tự chuyển `DaNhan`; ghi sự kiện `YeuCauHoan`, thông báo shop.
- Luồng phiếu (R-19): `ChoNguoiBan` → shop có 3 ngày chấp nhận (S-030) hoặc kháng cáo (S-031), quá hạn tự chấp nhận (`resolution = TuDong`) → `ChoGuiTra`: người mua có 7 ngày gửi hàng trả (C-043, `POST .../return/shipment`), quá hạn thì phiếu `DaHuy` và đơn `DaNhan` → `DangGuiTra` → shop xác nhận đã nhận hàng trả → `HoanTat`, hoàn toàn bộ vào Ví Anhà (R-15). Shop được kháng cáo cả sau khi nhận hàng trả nếu hàng không đúng mô tả.
- Bằng chứng tối đa **6 URL cho cả hồ sơ** (gồm bằng chứng kháng cáo của shop và bổ sung qua C-057/S-043); hai bên xem được bằng chứng của nhau.

### Đối chiếu thiết kế

- Một phiếu HoanHang cho cặp orderId/storeId theo schema. DB cần bổ sung trạng thái phiếu (`ChoGuiTra`, `DangGuiTra`, `TuChoi`, `DaHuy`), bên chịu phí gửi trả và các mốc gửi/nhận hàng trả. Xem R-04, R-19. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=173-10529)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: [shop-orders.tsp](../../../packages/api-spec/typespec/shop-orders.tsp), operation `BuyerOrders_requestBuyerReturn`; hook sinh `useBuyerOrdersRequestBuyerReturn`.
- Chưa có controller/service NestJS và kiểm thử HTTP.
