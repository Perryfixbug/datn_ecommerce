# S-030 Chấp nhận hoàn hàng

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Xem [TypeSpec](../../../packages/api-spec/typespec/seller-orders.tsp) và [mô hình dùng chung](../../../packages/api-spec/typespec/order-common.tsp).

| Trường                     | Nội dung                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [S-030](../../specs/functions.md#L286)                                                                                                                                                                                                                                         |
| Tham chiếu nghiệp vụ       | U9; 1.61                                                                                                                                                                                                                                                                       |
| Actor                      | Người bán                                                                                                                                                                                                                                                                      |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/acceptance`<br>`POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/receipt`                                                                                                                            |
| Operation                  | `SellerOrders.acceptSellerReturn`, `SellerOrders.confirmSellerReturnReceipt`                                                                                                                                                                                                   |
| Xác thực và quyền truy cập | Bearer access token, vai trò `NguoiBan`. Gian hàng `storeId` phải thuộc người bán trong phiên; dữ liệu giới hạn tới đơn shop của gian hàng đó.                                                                                                                                 |
| Idempotency/transaction    | Chấp nhận: cập nhật có điều kiện, gọi lặp khi phiếu đã `ChoGuiTra` trả `200`. Xác nhận nhận hàng: một transaction cho trạng thái phiếu, đơn và giao dịch hoàn tiền (khóa `uq_giaodichvi_iddonhang` chống ghi trùng); gọi lặp khi phiếu đã `HoanTat` do xác nhận này trả `200`. |

### Request

- Path `storeId`, `orderId`. Cả hai thao tác không có body.

### Response thành công

- Chấp nhận `200` `ReturnDetail`: `status = ChoGuiTra`, `resolution = NguoiBan`, `respondedAt`, `acceptedAt`, `buyerShipDeadlineAt = acceptedAt + 7 ngày`; `refund` vẫn `null`.
- Xác nhận đã nhận hàng trả `200` `ReturnDetail`: `status = HoanTat`, `receivedBackAt`, `refund` (toàn bộ khoản đã thu, đích `ViAnha`), `completedAt`; đơn shop `DaHoanTien`.

### Lỗi

- `401`: thiếu, sai hoặc hết hạn access token.
- `403 FORBIDDEN`: phiên không có vai trò người bán.
- `404 NOT_FOUND`: gian hàng không thuộc người bán, đơn không thuộc gian hàng hoặc chưa có phiếu (không phân biệt để tránh dò ID).
- `409 RETURN_STATUS_CONFLICT`: chấp nhận khi phiếu không ở `ChoNguoiBan`; xác nhận nhận hàng khi phiếu không ở `DangGuiTra`.
- `409 RETURN_RESPONSE_EXPIRED`: chấp nhận khi đã quá `sellerResponseDeadlineAt` (hệ thống đã/ sẽ tự chấp nhận).

### Quy tắc nghiệp vụ

- R-19 (thay R-14): chấp nhận **không hoàn tiền ngay**; phiếu chuyển `ChoGuiTra`, đơn giữ `DangHoanHang`, người mua có 7 ngày gửi hàng trả (C-043). Quá hạn 3 ngày shop chưa phản hồi, hệ thống tự chấp nhận với `resolution = TuDong`, hiệu ứng như endpoint chấp nhận.
- Người mua không gửi hàng trong 7 ngày: phiếu `DaHuy`, đơn `DaNhan` và giải ngân cho shop.
- Shop xác nhận đã nhận hàng trả khi phiếu `DangGuiTra` → hoàn toàn bộ khoản đã thu của đơn shop vào Ví Anhà người mua (R-04, R-15); ví chưa kích hoạt → `refund.status = ChoKichHoatVi`. Nếu hàng trả không đúng mô tả, shop kháng cáo (S-031) thay vì xác nhận.
- Ghi sự kiện `ChapNhanHoan`, `NhanHangTra`, `HoanTien`; thông báo người mua.
- `returnShippingFeeBearer` (`NguoiBan` nếu lỗi shop, `NguoiMua` nếu đổi ý) chỉ ghi nhận, không tính tiền.

### Đối chiếu thiết kế

- Ghi nhận chấp nhận, nhận hàng trả và trạng thái hoàn tiền riêng. SLA, tự chấp nhận và xử lý tiền xem R-04, R-19. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-11403)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: [seller-orders.tsp](../../../packages/api-spec/typespec/seller-orders.tsp), operation `SellerOrders_acceptSellerReturn`, `SellerOrders_confirmSellerReturnReceipt`; hook sinh `useSellerOrdersAcceptSellerReturn`, `useSellerOrdersConfirmSellerReturnReceipt`.
- Chưa có controller/service NestJS và kiểm thử HTTP.
