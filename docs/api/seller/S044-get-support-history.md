# S-044 Xem lịch sử, kết quả yêu cầu

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-support.tsp](../../../packages/api-spec/typespec/seller-support.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-044](../../specs/functions.md#L310)                                                              |
| Tham chiếu nghiệp vụ       | U22; 1.126; R-04; R-05                                                                              |
| Actor                      | Người bán                                                                                           |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/cases`<br>`GET /api/v1/seller/stores/{storeId}/cases/{caseId}` |
| Operation                  | `SellerSupportCases_listSellerCases`, `SellerSupportCases_getSellerCase`                            |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; gian hàng thuộc người bán, chỉ tranh chấp của gian hàng đó. |

### Request

- Danh sách: `cursor` (`<thời điểm mở UTC>|<caseId>`), `limit` 1–50 (mặc định 20), `status` (`ChoXuLy`/`DaXuLy`).
- Chi tiết: path `caseId` dạng `dispute:<orderId>:<storeId>`.

### Response thành công

- `200 SellerDisputePage`: `items` (`caseId`, `status`, `subject`, `buyerName`, `createdAt`, `closedAt`), `nextCursor`, `total`.
- `200 SellerDisputeDetail`: thêm `returnReason`, `canAddEvidence`, `evidence[]` của cả hai bên, `outcome` (`NguoiMuaThang`/`NguoiBanThang`/`null`), `resolutionReason`, `history[]` công khai.

### Lỗi

- `400`: tham số sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng hoặc tranh chấp không thuộc người bán.

### Quy tắc nghiệp vụ

- Chỉ tranh chấp hoàn hàng; người bán không thấy báo cáo hay khiếu nại của người mua về gian hàng/sản phẩm (quyết định chủ dự án).
- Lịch sử là bản chiếu cho bên tham gia (R-05): không trả ID nhân viên, ghi chú nội bộ hay liên hệ người mua.
- Hiệu lực tài chính sau phán quyết theo R-04/R-09 hiển thị ở đơn shop và ví, không ở endpoint này.

### Đối chiếu thiết kế

- Thay `/seller/cases` bằng route có `storeId` theo R-07. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-19392)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `SellerSupportCases.listSellerCases`, `SellerSupportCases.getSellerCase`. Chưa có handler NestJS và kiểm thử HTTP.
