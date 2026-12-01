# C-058 Xem lịch sử, kết quả yêu cầu

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [shop-support.tsp](../../../packages/api-spec/typespec/shop-support.tsp). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| Mã chức năng               | [C-058](../../specs/functions.md#L212)                                  |
| Tham chiếu nghiệp vụ       | U22; 1.126; R-05                                                        |
| Actor                      | Người mua                                                               |
| Method/path                | `GET /api/v1/support/cases`<br>`GET /api/v1/support/cases/{caseId}`     |
| Operation                  | `ShopSupportCases_listSupportCases`, `ShopSupportCases_getSupportCase`  |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; chỉ hồ sơ người mua là bên gửi. |

### Request

- Danh sách: `cursor` (`<thời điểm tạo UTC>|<caseId>`), `limit` 1–50 (mặc định 20), `kind` (`complaint`/`report`/`dispute`), `status` (`ChoXuLy`/`DaXuLy`).
- Chi tiết: path `caseId` như C-057.

### Response thành công

- `200 SupportCasePage`: `items` (`caseId`, `kind`, `status`, `subject` gồm đơn/gian hàng/sản phẩm liên quan, `createdAt`, `closedAt`), `nextCursor`, `total`.
- `200 SupportCaseDetail`: thêm `reportReason`, `content`, `canAddEvidence`, `evidence[]` (bằng chứng các bên được phép xem), `outcome` theo loại (`ChapNhan`/`TuChoi`, `ViPham`/`KhongViPham`, `NguoiMuaThang`/`NguoiBanThang`) hoặc `null`, `resolutionReason`, `history[]` (`action`, `note`, `createdAt`).

### Lỗi

- `400`: query hoặc ID sai định dạng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `404`: hồ sơ không tồn tại hoặc không thuộc người mua.

### Quy tắc nghiệp vụ

- Tạo mới nhất trước, cùng thời điểm theo `caseId` giảm dần.
- Tranh chấp hoàn hàng (`dispute:orderId:storeId`) của người mua xuất hiện cùng báo cáo/khiếu nại.
- Lịch sử là bản chiếu cho bên tham gia (R-05): không trả ID nhân viên, ghi chú nội bộ hay thông tin khóa sản phẩm ngoài kết quả công khai.

### Đối chiếu thiết kế

- Đổi route đề xuất `support/requests/{requestId}` thành `support/cases/{caseId}` để dùng chung ID hồ sơ Admin A-029. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=394-16314)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- TypeSpec: `ShopSupportCases.listSupportCases`, `ShopSupportCases.getSupportCase`. Chưa có handler NestJS và kiểm thử HTTP.
