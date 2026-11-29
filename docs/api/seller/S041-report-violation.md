# S-041 Báo cáo vi phạm

Trạng thái **BỎ KHỎI THIẾT KẾ** — không có operation TypeSpec. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường               | Nội dung                                            |
| -------------------- | --------------------------------------------------- |
| Mã chức năng         | [S-041](../../specs/functions.md#L307)              |
| Tham chiếu nghiệp vụ | U22; 1.123                                          |
| Actor                | Người bán (không còn áp dụng)                       |
| Method/path          | Không có (đề xuất cũ `POST /api/v1/seller/reports`) |

### Lý do

- Theo quyết định của chủ dự án: người bán không gửi báo cáo vi phạm hay khiếu nại; người bán chỉ xử lý yêu cầu hoàn hàng (S-029–S-031) và tranh chấp phát sinh từ đó (S-043, S-044).
- Chỉ người mua báo cáo sản phẩm hoặc gian hàng (C-055). Mã S-041 giữ lại để truy vết.

### Liên kết triển khai

- Không có TypeSpec, handler hay kiểm thử HTTP.
