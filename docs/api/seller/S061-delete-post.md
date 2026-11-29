# S-061 Gỡ video ngắn

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-061](../../specs/functions.md#L337)                                                                            |
| Tham chiếu nghiệp vụ       | U16; Lớp BaiViet.delete                                                                                           |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `DELETE /api/v1/seller/stores/{storeId}/short-videos/{videoId}`                                                   |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- `storeId` và `videoId`.

### Response thành công

- Kết quả gỡ video khỏi bề mặt công khai. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Bài ngoài phạm vi hoặc trạng thái không cho gỡ.

### Quy tắc nghiệp vụ

- Truy vết kết quả gỡ. Vòng đời lưu media và số liệu kèm theo cần chốt.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
