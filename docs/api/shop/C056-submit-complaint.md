# C-056 Gửi khiếu nại

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-support.tsp](../../../packages/api-spec/typespec/shop-support.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| Mã chức năng               | [C-056](../../specs/functions.md#L210)                                  |
| Tham chiếu nghiệp vụ       | U22; 1.124; R-05; R-14                                                  |
| Actor                      | Người mua                                                               |
| Method/path                | `POST /api/v1/complaints`                                               |
| Operation                  | `ShopSupportSubmissions_createComplaint`                                |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; đơn chính phải thuộc người mua. |

### Request

- Body `ComplaintInput`: `orderId` (bắt buộc), `storeId` (tùy chọn, đơn shop trong đơn chính), `content` 1–2000 ký tự, `evidenceUrls` tối đa 6 `EvidenceUrl`.

### Response thành công

- `201 SupportCaseDetail` với `caseId` dạng `complaint:<id>`, `kind: "complaint"`, `status: "ChoXuLy"`.

### Lỗi

- `400`: body sai ràng buộc.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: đơn hoặc đơn shop không tồn tại hoặc không thuộc người mua.

### Quy tắc nghiệp vụ

- Khiếu nại gửi sàn xử lý theo A-029–A-031; không thay thế yêu cầu hoàn hàng C-042 và tranh chấp hoàn hàng.
- Người bán không gửi khiếu nại (S-042 bỏ khỏi thiết kế).

### Đối chiếu thiết kế

- Prisma `KhieuNai` chỉ có `idDonHang`; `storeId` tùy chọn cần thêm cột khi triển khai hoặc bỏ khỏi hợp đồng (câu hỏi mở).

### Liên kết triển khai

- TypeSpec: `ShopSupportSubmissions.createComplaint`. Chưa có handler NestJS và kiểm thử HTTP.
