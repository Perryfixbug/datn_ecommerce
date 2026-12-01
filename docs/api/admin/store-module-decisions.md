# Quyết định triển khai module gian hàng

Phạm vi A-001–A-007 được duyệt ngày 26/11/2026. Tài liệu này chốt các mục TBD
của nhóm gian hàng; không áp dụng cho các module admin còn lại.

## Quyền

Access token hiện có và tài khoản nhân viên còn HoatDong trong DB.

| chucVu          | Quyền                                            |
| --------------- | ------------------------------------------------ |
| QuanTriVien     | stores.read, stores.review, stores.manage-status |
| KiemDuyetVien   | stores.read, stores.review                       |
| NhanVienVanHanh | stores.read, stores.manage-status                |

Chức vụ khác bị từ chối; không tự cấp quyền hoặc sửa tài khoản có sẵn.

## Hợp đồng

Nguồn chuẩn: packages/api-spec/typespec/admin-stores.tsp và interface Stores trong admin.tsp.
Prefix /api/v1/admin/stores. GET danh sách/chi tiết; POST approval/rejection/lock/unlock.
Danh sách lọc search (tên/mã, không phân biệt hoa thường), status, verificationStatus.
Cursor là ID giảm dần; limit mặc định 20, tối đa 100. Total theo bộ lọc, không theo cursor.
Response loại bỏ mật khẩu, token và số CCCD đầy đủ. Chi tiết có thông tin thuế, số CCCD đã che
(`idNumberMasked`, chỉ 4 số cuối) và ảnh CCCD hai mặt (`idFrontUrl`, `idBackUrl`) phục vụ xét duyệt;
hai URL ảnh chỉ trả cho chức vụ có `stores.review` (QuanTriVien, KiemDuyetVien), chức vụ khác nhận `null`.
ID là chuỗi số nguyên dương trong miền PostgreSQL bigint. Lý do 1–500 ký tự, không chỉ khoảng trắng.
Request sai 400, thiếu/sai token 401, thiếu quyền 403, không có shop 404, sai trạng thái/cạnh tranh 409.
Thao tác thành công trả 200, lỗi theo error envelope chung.

## Nghiệp vụ

- Approval: hồ sơ cửa hàng ChoDuyet → DaXacMinh, xóa lý do từ chối, ghi thời gian duyệt.
- Rejection: ChoDuyet → TuChoi, bắt buộc reason; ghi thời gian xét duyệt.
- Hai thao tác chỉ cập nhật hồ sơ xét duyệt của cửa hàng theo ID và giữ trạng thái kinh doanh hiện tại.
- Lock: HoatDong/TamDong → BiKhoa, bắt buộc reason.
- Unlock: BiKhoa → TamDong, cửa hàng DaXacMinh và tài khoản người bán HoatDong.
- Retry sai trạng thái trả 409, không ghi thêm audit hoặc thông báo; chưa dùng Idempotency-Key.
- Ghi trạng thái, AuditLog và ThongBao HeThong trong cùng transaction Serializable.
- Không gửi email, gọi provider ngoài hoặc tự chuyển trạng thái đơn hàng/sản phẩm.
- Hồ sơ mới (S-003 `POST /api/v1/seller/stores`) và hồ sơ gửi lại (`POST /api/v1/seller/stores/{storeId}/submission`)
  ghi `ThongBao` `HeThong` cho mọi nhân viên `HoatDong` có `stores.review` trong cùng giao dịch: `loaiDoiTuong` `store`,
  `doiTuongLienQuan` và `idCuaHang` là ID cửa hàng. A-042/A-043 trả `target: { kind: "store", id }` để client mở
  `/stores/{id}`; quyền xem vẫn do A-003 kiểm tra.

## Vận hành

Cần áp dụng migration 20261126020000_add_audit_log và 20261129000000_store_verification trước khi dùng luồng xét duyệt.
Không chạy migration/seed trong quá trình triển khai. Test HTTP dùng Prisma mock,
không thay thế kiểm chứng isolation/rollback/ràng buộc bằng PostgreSQL test riêng.

### Chuyển trạng thái lịch sử

Migration ưu tiên quyết định mới nhất trong AuditLog theo ID cửa hàng. Nếu người bán có đúng một cửa hàng, có thể dùng trạng thái cũ cấp người bán khi thiếu nhật ký. Với người bán có nhiều cửa hàng, bản ghi thiếu bằng chứng giữ `ChuaNop` để review trước khi vận hành.

```sql
SELECT s."idCuaHang", s."idNguoiBan", seller."trangThaiXacMinh" AS "trangThaiCu"
FROM "CuaHang" s
JOIN "NguoiBan" seller USING ("idNguoiBan")
WHERE s."trangThaiXacMinh" = 'ChuaNop'
  AND seller."trangThaiXacMinh" <> 'ChuaNop'
  AND EXISTS (
    SELECT 1 FROM "CuaHang" sibling
    WHERE sibling."idNguoiBan" = s."idNguoiBan"
      AND sibling."idCuaHang" <> s."idCuaHang"
  );
```
