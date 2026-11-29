# C-057 Bổ sung thông tin yêu cầu

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-support.tsp](../../../packages/api-spec/typespec/shop-support.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| Mã chức năng               | [C-057](../../specs/functions.md#L211)                                  |
| Tham chiếu nghiệp vụ       | U22; 1.125; R-05; R-14                                                  |
| Actor                      | Người mua                                                               |
| Method/path                | `POST /api/v1/support/cases/{caseId}/evidence`                          |
| Operation                  | `ShopSupportCases_addCaseEvidence`                                      |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; người mua là bên gửi của hồ sơ. |

### Request

- Path `caseId`: `complaint:<id>`, `report:<id>` hoặc `dispute:<orderId>:<storeId>` (dùng chung Admin, R-05).
- Body `EvidenceInput`: `note` 1–2000 ký tự và/hoặc `evidenceUrls` tối đa 6 `EvidenceUrl`; cần ít nhất một.

### Response thành công

- `201 EvidenceEntry`: `submittedBy: "NguoiMua"`, `note`, `urls`, `submittedAt`.

### Lỗi

- `400`: ID/body sai ràng buộc hoặc thiếu cả `note` lẫn `evidenceUrls`.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: hồ sơ không tồn tại hoặc người mua không phải bên gửi.
- `409`: hồ sơ đã kết luận (`DaXuLy`), kể cả khi bị đóng đồng thời.

### Quy tắc nghiệp vụ

- Cho bổ sung khi hồ sơ còn mở, gồm khi sàn yêu cầu bổ sung; khóa sau kết luận (R-05).
- Kiểm tra trạng thái và ghi bằng chứng trong cùng giao dịch, khóa hàng hồ sơ để không ghi sau khi Admin kết luận.
- Ghi một mục lịch sử `BoSung` hiển thị cho các bên tham gia.

### Liên kết triển khai

- TypeSpec: `ShopSupportCases.addCaseEvidence`. Chưa có handler NestJS và kiểm thử HTTP.
