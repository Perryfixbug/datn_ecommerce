# S-058 Kết thúc livestream

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-058](../../specs/functions.md#L334)                                                                            |
| Tham chiếu nghiệp vụ       | U16; 1.139                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/end`                                                 |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- streamId.

### Response thành công

- Trạng thái kết thúc và trạng thái lưu video nếu có.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Phiên chưa phát, ngoài phạm vi hoặc đã kết thúc.

### Quy tắc nghiệp vụ

- Dừng phát, lưu video theo kịch bản; giải pháp lưu trữ chưa chọn.
- Chốt thời điểm kết thúc, lưu trữ video và retry.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
