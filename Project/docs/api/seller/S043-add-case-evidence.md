# S-043 Bổ sung thông tin yêu cầu

Trạng thái **CHƯA LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-043](../../specs/functions.md#L309)                                                                            |
| Tham chiếu nghiệp vụ       | U22; 1.125                                                                                                        |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `POST /api/v1/seller/cases/{caseId}/evidence`                                                                     |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Request

- caseId, nội dung bổ sung và bằng chứng.

### Response thành công

- Nội dung bổ sung đã tiếp nhận.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Hồ sơ đã đóng hoặc ngoài phạm vi.

### Quy tắc nghiệp vụ

- Thêm nội dung/bằng chứng khi yêu cầu chờ xử lý, chặn nếu đã đóng.
- Chốt định danh dùng chung và xử lý khi đóng hồ sơ đồng thời.

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
