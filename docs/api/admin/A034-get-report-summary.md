# A-034 Tra cứu lịch sử xử lý hồ sơ

> Trạng thái triển khai: **ĐÃ LÀM** backend, TypeSpec và kiểm thử HTTP. A-034 là lịch sử xử lý theo xác nhận của người dùng, không phải báo cáo tổng hợp.

- Method/path: GET /api/v1/admin/case-history.
- Authentication: Bearer access token của nhân viên đang hoạt động.
- Quyền đọc: QuanTriVien, NhanVienVanHanh, KiemDuyetVien; chức vụ khác trả 403.
- Query bắt buộc: caseId theo định dạng complaint:id, report:id hoặc dispute:orderId:storeId; mỗi ID là bigint dương không vượt 9223372036854775807.
- Query tùy chọn: cursor dạng thời gian UTC ISO 8601 có mili giây và ID lịch sử bigint dương, nối bằng dấu |; không cần bản ghi con trỏ còn tồn tại. limit nguyên 1–100, mặc định 20. Sắp xếp theo thoiGian rồi idLichSuXuLy tăng dần; con trỏ chỉ có ý nghĩa trong cùng hồ sơ.
- Thành công 200: items chứa historyId, actorId, action, reason (có thể null), createdAt (ISO 8601 UTC); nextCursor là cặp thời gian/ID cuối trang hoặc null. Hồ sơ tồn tại nhưng chưa có lịch sử trả items rỗng.
- Kiểm tra hồ sơ nguồn tồn tại trước khi đọc lịch sử, trả 404 nếu không có hồ sơ. Chỉ truy vấn LichSuXuLy theo đúng khóa hồ sơ; không trả email, số điện thoại hoặc trường nội bộ.
- Lỗi: 400 VALIDATION_ERROR nếu query sai/ID vượt bigint; 401 token sai hoặc thiếu; 403 thiếu quyền; 404 không có hồ sơ; 500 lỗi nội bộ không lộ DB.
- Chỉ đọc, không tạo AuditLog, thông báo hoặc thay đổi trạng thái. Không tạo hay áp dụng migration/seed.
- TypeSpec: packages/api-spec/typespec/admin-case-history.tsp; runtime: apps/api/src/modules/admin-case-history; kiểm thử HTTP: apps/api/test/admin-case-history.spec.ts.
