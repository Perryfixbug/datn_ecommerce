# S-062 Xem hiệu quả marketing

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-062](../../specs/functions.md#L338)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.141                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/marketing/analytics`                                                                          |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Loại chương trình và khoảng thời gian.

### Response thành công

- Lượt dùng voucher, lượt xem và doanh thu quy về chương trình.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Loại hoặc kỳ báo cáo sai.

### Quy tắc nghiệp vụ

- Theo dõi lượt dùng voucher, lượt xem livestream/bài viết, doanh thu từng chương trình.
- Chốt định nghĩa lượt xem và phương pháp quy doanh thu.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
