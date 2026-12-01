# S-031 Từ chối hoàn hàng

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Xem [TypeSpec](../../../packages/api-spec/typespec/seller-orders.tsp) và [mô hình dùng chung](../../../packages/api-spec/typespec/order-common.tsp). R-24 thay thao tác "kháng cáo" cũ bằng "từ chối hoàn hàng"; tên tệp giữ nguyên để không gãy liên kết.

| Trường                     | Nội dung                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-031](../../specs/functions.md#L287)                                                                                                         |
| Tham chiếu nghiệp vụ       | U9; 1.61; R-24                                                                                                                                 |
| Actor                      | Người bán                                                                                                                                      |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/orders/{orderId}/return/refusal`                                                                         |
| Operation                  | `SellerOrders.refuseSellerReturn`                                                                                                              |
| Xác thực và quyền truy cập | Bearer access token, vai trò `NguoiBan`. Gian hàng `storeId` phải thuộc người bán trong phiên; dữ liệu giới hạn tới đơn shop của gian hàng đó. |
| Idempotency/transaction    | Một tranh chấp cho mỗi yêu cầu hoàn (khóa `orderId`, `storeId`). Gọi lặp khi phiếu đã `DangTranhChap` trả `409 RETURN_STATUS_CONFLICT`.        |

### Request

- Path `storeId`, `orderId`.
- Body `ReturnRefusalInput`: `reason` 1–1000 ký tự (bắt buộc); `evidenceUrls` tùy chọn, tối đa 5 `EvidenceUrl` theo schema và tổng URL của cả hồ sơ (gồm bằng chứng người mua) không vượt 6.

### Response thành công

- `200` `ReturnDetail`: `status = DangTranhChap`, `respondedAt`, `refusal` (`reason`, `evidenceUrls`, `refusedAt`), `dispute` với `disputeId = dispute:{orderId}:{storeId}`, `dispute.status = ChoXuLy`.

### Lỗi

- `401`: thiếu, sai hoặc hết hạn access token.
- `403 FORBIDDEN`: phiên không có vai trò người bán.
- `404 NOT_FOUND`: gian hàng không thuộc người bán, đơn không thuộc gian hàng hoặc chưa có phiếu (không phân biệt để tránh dò ID).
- `400 VALIDATION_ERROR`: thiếu lý do, URL sai định dạng hoặc quá 5 URL.
- `409 RETURN_STATUS_CONFLICT`: phiếu không ở `ChoNguoiBan` (đã chấp nhận, đã tự chấp nhận, đã từ chối...).
- `409 RETURN_RESPONSE_EXPIRED`: đã quá `sellerResponseDeadlineAt` (hệ thống tự chấp nhận).
- `409 EVIDENCE_LIMIT_EXCEEDED`: tổng URL bằng chứng của hồ sơ vượt 6.

### Quy tắc nghiệp vụ

- R-24 (thay phần kháng cáo của R-19): người bán **không kháng cáo**. Trong 3 ngày kể từ yêu cầu, người bán chấp nhận (S-030, không phân xử thêm) hoặc từ chối bằng endpoint này; quá hạn hệ thống tự chấp nhận.
- Từ chối tự mở tranh chấp cho Admin A-033 phân xử với kết quả `NguoiMuaThang | NguoiBanThang` (R-04). Đơn shop giữ `DangHoanHang`. Mỗi yêu cầu hoàn tối đa một tranh chấp.
- Phân xử trước, gửi hàng sau:
  - `NguoiMuaThang` → phiếu `ChoGuiTra`, người mua có 7 ngày gửi hàng trả (C-043), sau đó shop xác nhận đã nhận (S-030) → `HoanTat`, hoàn vào Ví Anhà (R-15).
  - `NguoiBanThang` → phiếu `TuChoi`, đơn `DaNhan` và giải ngân.
- Không có tranh chấp sau khi nhận hàng trả: khi phiếu `DangGuiTra`, shop chỉ xác nhận đã nhận hàng (S-030).
- Hiệu lực trạng thái/tài chính sau A-033 cần handler riêng vì A-033 hiện chỉ ghi phán quyết.
- Bằng chứng tối đa 6 URL cho cả hồ sơ; hai bên xem được bằng chứng của nhau. Ghi sự kiện `TuChoiHoan`, thông báo người mua và tạo hồ sơ hiển thị ở A-029.

### Đối chiếu thiết kế

- Tranh chấp chuyển sang Admin A-033 theo ID `dispute:{orderId}:{storeId}`. Phán quyết được ghi và thông báo hai bên; chưa có tự chuyển tiền. Xem R-04–R-05, R-24. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-19392)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: [seller-orders.tsp](../../../packages/api-spec/typespec/seller-orders.tsp), operation `SellerOrders_refuseSellerReturn`; hook sinh `useSellerOrdersRefuseSellerReturn` (thay `useSellerOrdersAppealSellerReturn`).
- Chưa có controller/service NestJS và kiểm thử HTTP.
