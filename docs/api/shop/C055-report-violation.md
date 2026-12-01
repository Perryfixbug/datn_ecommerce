# C-055 Báo cáo vi phạm

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-support.tsp](../../../packages/api-spec/typespec/shop-support.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                             |
| -------------------------- | -------------------------------------------------------------------- |
| Mã chức năng               | [C-055](../../specs/functions.md#L209)                               |
| Tham chiếu nghiệp vụ       | U22; 1.123; R-05; R-08; R-19; R-23                                   |
| Actor                      | Người mua                                                            |
| Method/path                | `POST /api/v1/reports`                                               |
| Operation                  | `ShopSupportSubmissions_createReport`                                |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua. Người bán không gửi báo cáo. |

### Request

- Body `ReportInput`:
  - `productId`: sản phẩm bị báo cáo, phải đang công khai. Không còn `targetType`/`targetId`; không có báo cáo gian hàng (R-23).
  - `reason`: `HangGia`, `HangCam`, `MoTaSai`, `Khac` (theo miền `BaoCao.lyDo`).
  - `description`: 1–2000 ký tự, có ký tự khác khoảng trắng.
  - `evidenceUrls`: tối đa 6 `EvidenceUrl` (https hoặc `/path`, ≤500 ký tự; tải file qua `POST /api/v1/uploads/signature` với purpose `evidence`). Giới hạn 6 URL tính cho cả hồ sơ, gồm bổ sung sau qua C-057 (R-19).

### Response thành công

- `201 SupportCaseDetail` với `caseId` dạng `report:<id>`, `kind: "report"`, `status: "ChoXuLy"`, `subject.productId`/`productName`, bằng chứng ban đầu và lịch sử mục `Tao`.

### Lỗi

- `400`: body sai ràng buộc (gồm gửi trường cũ `targetType`/`targetId` thay cho `productId`).
- `401`/`403`: thiếu phiên hoặc không phải người mua (gồm tài khoản người bán).
- `404`: sản phẩm không tồn tại hoặc không công khai (gồm sản phẩm của gian hàng `TamDong`/`BiKhoa`).
- `409`: người mua đã có báo cáo `ChoXuLy` cho cùng sản phẩm.

### Quy tắc nghiệp vụ

- R-23: **không có báo cáo shop**; người mua chỉ báo cáo sản phẩm. Bỏ báo cáo người dùng trong đặc tả gốc.
- Báo cáo chuyển sang Admin xem và kết luận (A-029/A-032); theo R-08 Admin quyết định khóa. Kết quả công khai với người báo cáo qua C-058.
- Chống trùng theo `(buyer, productId, status = ChoXuLy)` trong cùng giao dịch ghi.

### Đối chiếu thiết kế

- Khớp Prisma `BaoCao` và A-032 hiện chỉ có báo cáo sản phẩm; không cần mở rộng đích báo cáo gian hàng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=298-15071)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopSupportSubmissions.createReport`; hook sinh `useShopSupportSubmissionsCreateReport`. Chưa có handler NestJS và kiểm thử HTTP.
