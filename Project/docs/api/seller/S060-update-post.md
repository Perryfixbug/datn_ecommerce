# S-060 Cập nhật video ngắn

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-060](../../specs/functions.md#L336)                                                                            |
| Tham chiếu nghiệp vụ       | U16; Lớp BaiViet.update                                                                                           |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `PATCH /api/v1/seller/stores/{storeId}/short-videos/{videoId}`                                                    |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tham chiếu video và các trường được phép sửa.

### Response thành công

- Video ngắn sau cập nhật. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Bài ngoài phạm vi hoặc trạng thái không cho sửa.

### Quy tắc nghiệp vụ

- Kiểm tra quyền với shop và video. Phạm vi sửa video đã công bố và hành vi media còn cần chốt.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
