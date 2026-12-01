# S-003 Đăng ký cửa hàng và hồ sơ chủ cửa hàng

Trạng thái **ĐÃ LÀM**. Bổ sung cho [S-003 Gửi hồ sơ cửa hàng](S003-submit-store-profile.md). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-003](../../specs/functions.md#L239)                                                                          |
| Tham chiếu nghiệp vụ       | U12; 1.75 (form đăng ký: thông tin cửa hàng, thuế, CCCD hai mặt → "Gửi hồ sơ"); R-07 (nhiều cửa hàng/người bán) |
| Actor                      | Người bán                                                                                                       |
| Method/path                | `POST /api/v1/seller/stores`<br>`GET /api/v1/seller/owner-profile`<br>`PUT /api/v1/seller/owner-profile`        |
| Xác thực và quyền truy cập | Bearer access token vai trò `NguoiBan`, tài khoản `HoatDong`. Chỉ đọc/ghi dữ liệu của chính người bán.          |

## Tạo cửa hàng

`POST /api/v1/seller/stores`, body `StoreRegistration`:

- `store` (bắt buộc): `name` 1–100 ký tự, không chỉ khoảng trắng; `description?` ≤ 2000; `imageUrl?` theo `StoreMediaUrl` (HTTPS tuyệt đối hoặc đường dẫn tương đối `/…`); `phone` 10 số bắt đầu bằng 0; `address` gồm `provinceCode` (2 số), `wardCode` (5 số, phải thuộc tỉnh) và `detail` 1–255 ký tự.
- `owner?` (hồ sơ chủ, `OwnerProfileInput`): `taxType` `CaNhan | HoKinhDoanh | DoanhNghiep`; `companyName?` bắt buộc khi `DoanhNghiep`; `taxCode?` 10 hoặc 13 số, bắt buộc trừ `CaNhan`; `idNumber` 12 số; `idFrontUrl`, `idBackUrl` theo `StoreMediaUrl`.
- Trường lạ ở mọi cấp bị từ chối 400.

Kết quả HTTP 201 `StoreDetails`: `verificationStatus` `ChoDuyet`, `status` `HoatDong`, `code` dạng `CH…` (mã công khai), `province`/`ward` là tên đơn vị hành chính phân giải từ mã.

Quy tắc, chạy trong một giao dịch Serializable:

- Tối đa **3 cửa hàng/người bán**, tính mọi trạng thái kinh doanh và xét duyệt; vượt giới hạn trả 409 `STORE_LIMIT_REACHED`.
- Người bán chưa có hồ sơ chủ đủ (loại thuế, số CCCD, ảnh hai mặt) phải gửi `owner`, nếu không trả 400 `OWNER_PROFILE_REQUIRED`. Đã có hồ sơ thì có thể bỏ `owner` để dùng hồ sơ đã lưu; gửi kèm `owner` thì ghi đè hồ sơ.
- Cửa hàng mới: `trangThai` `HoatDong`, `trangThaiXacMinh` `ChoDuyet`, `thoiGianNop` thời điểm tạo, `ngayMoCuaHang` ngày hiện tại theo Asia/Ho_Chi_Minh, `maTinh` theo `provinceCode`, `giaoDien` mặc định rỗng.
- Cửa hàng `ChoDuyet` chưa công khai và chưa bán được (R-17, R-23) cho tới khi Admin duyệt (A-004).
- Mọi nhân viên đang hoạt động có quyền `stores.review` (QuanTriVien, KiemDuyetVien) nhận `ThongBao` `HeThong` với đích `store` trong cùng giao dịch; ghi thông báo thất bại thì không tạo cửa hàng.

## Hồ sơ chủ cửa hàng

Lưu ở `NguoiBan` (`loaiThue`, `tenDoanhNghiep`, `maSoThue`, `soCCCD`, `matTruocCCCD`, `matSauCCCD`), dùng chung mọi cửa hàng của người bán.

- `GET /api/v1/seller/owner-profile` trả `OwnerProfile`: `completed`, `locked`, `taxType`, `companyName`, `taxCode`, `idNumberMasked` (chỉ hiện 4 số cuối, ví dụ `********7890`), `idFrontUrl`, `idBackUrl`. Không bao giờ trả số CCCD đầy đủ.
- `PUT /api/v1/seller/owner-profile`, body `OwnerProfileInput` như trên, ghi đè hồ sơ và trả `OwnerProfile`. Dùng khi cập nhật sau khi bị từ chối (ví dụ ảnh CCCD mờ) trước khi gửi lại qua `POST /api/v1/seller/stores/{storeId}/submission`.
- **Khóa hồ sơ**: khi hồ sơ đã đủ và người bán có ít nhất một cửa hàng `DaXacMinh`, mọi thay đổi (PUT hoặc `owner` khi tạo cửa hàng) trả 409 `OWNER_PROFILE_LOCKED`. Hồ sơ cũ còn thiếu (ví dụ dữ liệu seed chưa có CCCD) vẫn được bổ sung.
- Số CCCD hoặc mã số thuế đã thuộc người bán khác trả 409 `OWNER_ID_TAKEN` hoặc `TAX_CODE_TAKEN`; ghi đồng thời vi phạm `uq_nguoiban_socccd`/`uq_nguoiban_masothue` (P2002) được ánh xạ sang cùng mã.

## Gửi lại hồ sơ

`POST /api/v1/seller/stores/{storeId}/submission` (xem [S-003 Gửi hồ sơ cửa hàng](S003-submit-store-profile.md)) yêu cầu hồ sơ chủ đủ (400 `OWNER_PROFILE_REQUIRED`) và báo nhân viên có quyền duyệt trong cùng giao dịch.

## Lỗi

| HTTP | Mã                                                | Khi nào                                                              |
| ---- | ------------------------------------------------- | -------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`                                | Sai định dạng, thiếu trường, trường lạ, sai ràng buộc theo loại thuế |
| 400  | `INVALID_ADDRESS_LOCATION`                        | Tỉnh không có hoặc xã không thuộc tỉnh                               |
| 400  | `OWNER_PROFILE_REQUIRED`                          | Chưa có hồ sơ chủ đủ và không gửi `owner`                            |
| 401  | `MISSING_ACCESS_TOKEN`, `REVOKED_ACCESS_TOKEN`, … | Thiếu/sai token, tài khoản bị khóa                                   |
| 403  | `FORBIDDEN`                                       | Không phải vai trò người bán                                         |
| 404  | `NOT_FOUND`                                       | Không có bản ghi `NguoiBan` đang hoạt động                           |
| 409  | `STORE_LIMIT_REACHED`                             | Đã có 3 cửa hàng                                                     |
| 409  | `OWNER_PROFILE_LOCKED`                            | Hồ sơ chủ đã khóa                                                    |
| 409  | `OWNER_ID_TAKEN`, `TAX_CODE_TAKEN`                | Số CCCD/mã số thuế thuộc người bán khác                              |
| 409  | `STORE_WRITE_CONFLICT`                            | Xung đột giao dịch Serializable, thử lại                             |

[TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) · [kiểm thử HTTP](../../../apps/api/test/seller-store-registration.spec.ts)
