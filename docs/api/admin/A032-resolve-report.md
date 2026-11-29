# A-032 Xử lý báo cáo vi phạm

> Trạng thái triển khai: **ĐÃ LÀM**: đã có hợp đồng, module NestJS và kiểm thử liên quan. Xem [bảng tiến độ và mức kiểm chứng](../admin-api.md#tổng-quan-tiến-độ).

- Trạng thái: đã triển khai source, TypeSpec và kiểm thử HTTP.
- Method/path: `POST /api/v1/admin/reports/{reportId}/resolution`.
- Quyền: QuanTriVien và KiemDuyetVien; NhanVienVanHanh chỉ đọc hồ sơ.
- Request: reportId dạng bigint dương; body outcome ViPham/KhongViPham, reason bắt buộc tối đa 1000 ký tự. Có thể gửi `lockProduct: true` khi kết luận `ViPham`.
- Thành công: 200, trả kết luận và nhân viên/thời gian xử lý; chỉ chuyển ChoXuLy sang DaKetLuan.
- Chi tiết response, lỗi và transaction: [Quyết định module báo cáo](report-module-decisions.md).
- Nếu Admin chọn khóa, cập nhật sản phẩm được báo cáo sang `Khoa` và ghi AuditLog trong cùng transaction với kết luận. Bỏ trường `lockProduct` khi chỉ kết luận báo cáo.
- TypeSpec: `packages/api-spec/typespec/admin-reports.tsp`; operation `Furniture.Admin.Reports.resolveAdminReport`.
- Runtime: `apps/api/src/modules/admin-reports/`; kiểm thử: `apps/api/test/admin-reports.spec.ts`.
