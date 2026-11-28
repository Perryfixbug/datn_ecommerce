# A-033 Quyết định tranh chấp hoàn hàng

> Trạng thái triển khai: **ĐÃ LÀM** backend, TypeSpec và kiểm thử HTTP. Xem [tiến độ](../admin-api.md#tổng-quan-tiến-độ).

- Method/path: POST /api/v1/admin/return-disputes/{disputeId}/decision.
- Authentication: Bearer access token của nhân viên đang hoạt động.
- Quyền: QuanTriVien và NhanVienVanHanh được phân xử; KiemDuyetVien chỉ được xem hồ sơ qua A-029/A-030.
- disputeId: dispute:orderId:storeId, hai ID bigint dương không vượt 9223372036854775807.
- Body: outcome NguoiMuaThang hoặc NguoiBanThang; reason bắt buộc, không chỉ khoảng trắng, tối đa 1000 ký tự; trim khi lưu. Bằng chứng hiện có được xem qua A-030, không ghi đè bằng chứng qua endpoint này.
- Thành công 200: disputeId, status DaPhanQuyet, outcome, reason, handlerId, decidedAt (ISO 8601 UTC).
- Chỉ ChoXuLy được chuyển sang DaPhanQuyet. Transaction Serializable cập nhật có điều kiện, lưu lịch sử LichSuXuLy và thông báo loại TranhChap cho người mua/người bán lấy từ quan hệ đơn hàng/cửa hàng. Nếu ghi bất kỳ bước nào thất bại, rollback toàn bộ. Xử lý lại hoặc xung đột transaction trả 409.
- Không tự hoàn tiền, đổi trạng thái HoanHang/DonHangRieng, số dư ví hoặc ghi trùng AuditLog. Chính sách tài chính tiếp tục cần quyết định nghiệp vụ riêng.
- Lỗi: 400 VALIDATION_ERROR; 401 token sai/thiếu; 403 thiếu quyền; 404 không có tranh chấp; 409 sai trạng thái/xung đột; 500 lỗi nội bộ không lộ DB.
- TypeSpec: packages/api-spec/typespec/admin-return-disputes.tsp; operation Furniture.Admin.ReturnDisputes.decideReturnDispute.
- Runtime: apps/api/src/modules/admin-return-disputes; test HTTP: apps/api/test/admin-return-disputes.spec.ts. Không tạo migration mới, không áp dụng migration hoặc seed cho endpoint này.
