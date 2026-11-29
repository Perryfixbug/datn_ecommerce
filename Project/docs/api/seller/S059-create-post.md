# S-059 Đăng video ngắn

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-059](../../specs/functions.md#L335)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.140                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/short-videos`                                                               |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- Tham chiếu video, tiêu đề hoặc nội dung ngắn và danh sách sản phẩm cùng shop.

### Response thành công

- Video ngắn và trạng thái đăng. Schema và mã HTTP xác định trong TypeSpec.

### Lỗi

- Tệp không hợp lệ hoặc sản phẩm ngoài gian hàng.

### Quy tắc nghiệp vụ

- Video ngắn thay bài viết theo R-10. Tách khỏi phiên livestream. Chốt media upload, kiểm duyệt và bề mặt đọc công khai.

### Đối chiếu thiết kế

- Dùng màn đăng video ngắn và lịch sử đăng. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-16861)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
