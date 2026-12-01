# C-043 Theo dõi kết quả hoàn hàng

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Xem [TypeSpec](../../../packages/api-spec/typespec/shop-orders.tsp) và [mô hình dùng chung](../../../packages/api-spec/typespec/order-common.tsp).

| Trường                     | Nội dung                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-043](../../specs/functions.md#L182)                                                                                                              |
| Tham chiếu nghiệp vụ       | U9; 1.57; 1.61                                                                                                                                      |
| Actor                      | Người mua                                                                                                                                           |
| Method/path                | `GET /api/v1/orders/{orderId}/stores/{storeId}/return`<br>`POST /api/v1/orders/{orderId}/stores/{storeId}/return/shipment`                          |
| Operation                  | `BuyerOrders.getBuyerReturn`, `BuyerOrders.markBuyerReturnShipped`                                                                                  |
| Xác thực và quyền truy cập | Bearer access token, vai trò `NguoiMua`. Người mua lấy từ phiên; đơn chính phải thuộc người mua trước khi đọc đơn shop.                             |
| Idempotency/transaction    | GET chỉ đọc. Báo gửi hàng là cập nhật có điều kiện; gọi lặp khi phiếu đã `DangGuiTra` trả `200` và chỉ ghi `returnTrackingCode` nếu trước đó trống. |

### Request

- Đọc phiếu: path `orderId`, `storeId`.
- Báo đã gửi hàng trả: path `orderId`, `storeId`; body `ReturnShipmentInput` với `trackingCode` tùy chọn 1–50 ký tự `[A-Za-z0-9._-]`.

### Response thành công

- GET `200` `ReturnDetail`: mã, trạng thái `ReturnStatus`, lý do, mô tả, bằng chứng người mua, `requestedAmount`, `returnShippingFeeBearer`, `sellerResponseDeadlineAt`, `respondedAt`, `acceptedAt`, `buyerShipDeadlineAt`, `shippedBackAt`, `returnTrackingCode`, `receivedBackAt`, `resolution`, `appeal` (`stage`, lý do và bằng chứng shop), `dispute` (`disputeId`, `status`, `outcome`, `reason`, `openedAt`, `decidedAt`), `refund`, `completedAt`, `timeline`.
- POST `200` `ReturnDetail`: `status = DangGuiTra`, `shippedBackAt`, `returnTrackingCode`; ghi sự kiện `GuiHangTra`, thông báo shop.
- Không trả người xử lý phía sàn; Admin xem qua A-029/A-033.

### Lỗi

- `401`: thiếu, sai hoặc hết hạn access token.
- `403 FORBIDDEN`: phiên không có vai trò người mua.
- `404 NOT_FOUND`: đơn không tồn tại, không thuộc người mua hoặc chưa có phiếu hoàn hàng (không phân biệt để tránh dò ID).
- `400 VALIDATION_ERROR` (POST): `trackingCode` sai định dạng.
- `409 RETURN_STATUS_CONFLICT` (POST): phiếu không ở `ChoGuiTra` hoặc `DangGuiTra`.
- `409 RETURN_SHIPMENT_EXPIRED` (POST): quá `buyerShipDeadlineAt`; phiếu đã hoặc sẽ bị hủy.

### Quy tắc nghiệp vụ

- Trạng thái phiếu (R-19): `ChoNguoiBan` → `ChoGuiTra` (shop chấp nhận hoặc tự chấp nhận sau 3 ngày) → `DangGuiTra` (người mua gửi hàng trong 7 ngày) → `HoanTat` (shop xác nhận nhận hàng, hoàn tiền). Nhánh khác: `ChoGuiTra` quá 7 ngày → `DaHuy`, đơn `DaNhan` và giải ngân; shop kháng cáo ở `ChoNguoiBan` hoặc `DangGuiTra` → `DangTranhChap`.
- Phân xử A-033: tranh chấp trước gửi hàng, người mua thắng → `ChoGuiTra` (bắt đầu hạn 7 ngày), shop thắng → `TuChoi`; tranh chấp sau khi shop nhận hàng trả, người mua thắng → `HoanTat`, shop thắng → `TuChoi`. `TuChoi` đưa đơn về `DaNhan` và giải ngân.
- `buyerShipDeadlineAt = acceptedAt + 7 ngày`. `returnShippingFeeBearer` chỉ ghi nhận bên chịu phí gửi trả, không tính tiền ở bản dev.
- `dispute.disputeId` dạng `dispute:{orderId}:{storeId}`, `outcome` `NguoiMuaThang | NguoiBanThang` như Admin (R-04).
- Hoàn tiền luôn vào Ví Anhà (R-15), trạng thái tiền tách riêng ở `refund`. Hai bên xem được bằng chứng của nhau; tổng bằng chứng cả hồ sơ tối đa 6 URL.

### Đối chiếu thiết kế

- Chiếu công khai trạng thái phiếu, phản hồi shop, hạn gửi hàng, phán quyết và dòng thời gian theo quyền. A-033 chỉ phân xử. Giữ trạng thái chuyển tiền riêng. Xem R-04–R-05, R-19. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=394-16314)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: [shop-orders.tsp](../../../packages/api-spec/typespec/shop-orders.tsp), operation `BuyerOrders_getBuyerReturn`, `BuyerOrders_markBuyerReturnShipped`; hook sinh `useBuyerOrdersGetBuyerReturn`, `useBuyerOrdersMarkBuyerReturnShipped`.
- Chưa có controller/service NestJS và kiểm thử HTTP.
