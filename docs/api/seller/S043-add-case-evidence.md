# S-043 Bổ sung thông tin yêu cầu

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-support.tsp](../../../packages/api-spec/typespec/seller-support.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [S-043](../../specs/functions.md#L309)                                                           |
| Tham chiếu nghiệp vụ       | U22; 1.125; R-04; R-05; R-14                                                                     |
| Actor                      | Người bán                                                                                        |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/cases/{caseId}/evidence`                                   |
| Operation                  | `SellerSupportCases_addSellerCaseEvidence`                                                       |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; gian hàng thuộc người bán và tranh chấp thuộc gian hàng. |

### Request

- Path `storeId`; `caseId` chỉ nhận `dispute:<orderId>:<storeId>` (`OrderCommon.DisputeId`), thành phần `storeId` phải trùng path.
- Body `EvidenceInput` (cùng C-057): `note` 1–2000 ký tự và/hoặc `evidenceUrls` tối đa 6 `EvidenceUrl`; cần ít nhất một.

### Response thành công

- `201 EvidenceEntry` với `submittedBy: "CuaHang"`.

### Lỗi

- `400`: ID/body sai ràng buộc hoặc thiếu cả hai trường.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng hoặc tranh chấp không thuộc người bán.
- `409`: tranh chấp đã phán quyết (`DaXuLy`), kể cả khi đóng đồng thời.

### Quy tắc nghiệp vụ

- Phạm vi tối thiểu: người bán chỉ bổ sung cho tranh chấp hoàn hàng của gian hàng mình, phát sinh sau kháng cáo S-031 (bằng chứng ban đầu gửi kèm kháng cáo). Không có hồ sơ báo cáo/khiếu nại phía người bán (S-041, S-042 bỏ).
- Cho bổ sung khi tranh chấp còn mở hoặc theo yêu cầu của sàn, khóa sau phán quyết A-033 (R-05). Kiểm tra trạng thái và ghi trong cùng giao dịch.
- Ghi mục lịch sử `BoSung` hiển thị cho người mua và người bán.

### Liên kết triển khai

- TypeSpec: `SellerSupportCases.addSellerCaseEvidence`. Chưa có handler NestJS và kiểm thử HTTP.
