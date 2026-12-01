# S-042 Gửi khiếu nại

Trạng thái **BỎ KHỎI THIẾT KẾ** — không có operation TypeSpec. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường               | Nội dung                                               |
| -------------------- | ------------------------------------------------------ |
| Mã chức năng         | [S-042](../../specs/functions.md#L308)                 |
| Tham chiếu nghiệp vụ | U22; 1.124                                             |
| Actor                | Người bán (không còn áp dụng)                          |
| Method/path          | Không có (đề xuất cũ `POST /api/v1/seller/complaints`) |

### Lý do

- Theo quyết định của chủ dự án: người bán không gửi khiếu nại hay báo cáo; người bán chỉ xử lý yêu cầu hoàn hàng (S-029–S-031). Phản đối yêu cầu hoàn hàng đi qua kháng cáo S-031, chuyển thành tranh chấp do sàn phân xử (A-033, R-04, R-14).
- Bằng chứng và lịch sử tranh chấp phía người bán xem tại S-043/S-044. Mã S-042 giữ lại để truy vết.

### Liên kết triển khai

- Không có TypeSpec, handler hay kiểm thử HTTP.
