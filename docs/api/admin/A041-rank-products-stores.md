# A-041 Xem xếp hạng sản phẩm, cửa hàng

> **ĐÃ LÀM**: hợp đồng TypeSpec, route GET /api/v1/admin/analytics/ranking và kiểm thử HTTP. Theo [functions.md](../../specs/functions.md), U18/1.122.

- Quyền và query như A-037; khoảng UTC [from, to), mặc định từ khi vận hành tới request, dựa trên GiaoDichVi ThanhToan/ThanhCong.thoiGianHoanTat.
- Chỉ lấy ChiTietDonHang của đơn có giao dịch thanh toán thành công trong kỳ; bỏ DonHangRieng đã hủy. Sản phẩm xếp theo tổng số lượng giảm dần, ID tăng dần khi đồng hạng; không trừ số lượng hoàn vì schema không lưu số lượng hoàn cho từng dòng.
- Cửa hàng xếp theo tổng tiền hàng donGia x soLuong - giamGiaPhanBo của các đơn trên, trừ HoanTien/ThanhCong cùng idDonHang/idCuaHang hoàn tất trước to. Không tính phí vận chuyển; tiền VND nguyên dạng chuỗi; doanh thu ròng có thể âm.
- Trả tối đa 10 hạng mỗi bảng, doanh thu giảm dần rồi ID tăng dần; tập rỗng trả mảng rỗng. 400 query sai, 401 thiếu token, 403 thiếu quyền, 500 lỗi nội bộ.
- Chỉ đọc; chưa có kiểm thử SQL tích hợp trên PostgreSQL với dữ liệu nghiệp vụ đầy đủ.
