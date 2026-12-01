# S-037 Cấu hình trả lời tự động

Trạng thái **CÓ HỢP ĐỒNG** — đã có TypeSpec, chưa có handler NestJS. Hợp đồng: [seller-messaging.tsp](../../../packages/api-spec/typespec/seller-messaging.tsp). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-037](../../specs/functions.md#L298)                                                               |
| Tham chiếu nghiệp vụ       | U8; 1.109; R-18                                                                                      |
| Actor                      | Người bán                                                                                            |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/auto-reply`<br>`PUT /api/v1/seller/stores/{storeId}/auto-reply` |
| Operation                  | `SellerAutoReply_getAutoReply`, `SellerAutoReply_setAutoReply`                                       |
| Xác thực và quyền truy cập | Bearer access token, vai trò người bán; `storeId` thuộc người bán trong phiên.                       |

### Request

- PUT body `AutoReplyInput`: `enabled` (bắt buộc), `message` 1–1000 ký tự (bắt buộc khi `enabled = true`).

### Response thành công

- `200 AutoReply`: `storeId`, `enabled`, `message` (hoặc `null`), `updatedAt` (hoặc `null`). Chưa cấu hình trả `enabled: false`, `message: null`.

### Lỗi

- `400`: body sai ràng buộc hoặc bật mà thiếu `message`.
- `401`/`403`: thiếu phiên hoặc không phải người bán.
- `404`: gian hàng không thuộc người bán.

### Quy tắc nghiệp vụ

- Cấu hình theo từng gian hàng; route có `storeId` thay `PUT /seller/store/auto-reply` (R-18).
- PUT thay toàn bộ cấu hình, gọi lặp cùng dữ liệu cho cùng kết quả. Khi tắt mà không gửi `message`, nội dung cũ được giữ.
- Tin tự động có `automatic: true`, không tính vào tỷ lệ phản hồi R-02.
- Điều kiện kích hoạt cụ thể (ví dụ chỉ tin đầu tiên của người mua trong hội thoại hay theo khoảng thời gian) và chống gửi lặp trong cùng hội thoại **còn mở**; hợp đồng chỉ mô tả cấu hình.

### Liên kết triển khai

- TypeSpec: `SellerAutoReply.getAutoReply`, `SellerAutoReply.setAutoReply`. Chưa có handler NestJS và kiểm thử HTTP.
