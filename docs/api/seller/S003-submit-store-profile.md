# S-003 Gửi hồ sơ cửa hàng

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-003](../../specs/functions.md#L239)                                                                            |
| Tham chiếu nghiệp vụ       | U12; 1.75                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/submission`                                                                 |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

- Yêu cầu Bearer token người bán và mã cửa hàng thuộc tài khoản. API dùng hồ sơ đang lưu gồm tên cửa hàng, số điện thoại và địa chỉ. Chưa cần gửi tệp hoặc body riêng.
- HTTP 200 trả `storeId`, `verificationStatus` là `ChoDuyet` và `submittedAt`.
- HTTP 400 nếu mã hoặc hồ sơ thiếu dữ liệu, HTTP 404 nếu cửa hàng không tồn tại hoặc khác chủ và HTTP 409 nếu cửa hàng bị khóa, đang chờ duyệt hoặc đã duyệt.
- Cần hồ sơ chủ cửa hàng đủ (thuế, CCCD hai mặt), nếu không trả HTTP 400 `OWNER_PROFILE_REQUIRED`. Gửi thành công báo mọi nhân viên có quyền duyệt (QuanTriVien, KiemDuyetVien) trong cùng giao dịch.
- Chỉ gửi từ `ChuaNop` hoặc `TuChoi`. Gửi lại cập nhật thời điểm nộp và xóa lý do từ chối, thời điểm duyệt cũ. Admin xét duyệt đúng cửa hàng qua A-004 và A-005.

Tạo cửa hàng mới (gửi duyệt ngay) và hồ sơ chủ cửa hàng: [S-003 Đăng ký cửa hàng](S003-register-store.md).

[TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử Seller → Admin](../../../apps/api/test/admin-stores.spec.ts).
