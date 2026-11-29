# C-044 Đánh giá sản phẩm đã mua

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-044](../../specs/functions.md#L188)                                                                                     |
| Tham chiếu nghiệp vụ       | U6; 1.101                                                                                                                  |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/orders/{orderId}/stores/{storeId}/reviews`                                                                   |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- Dòng hàng, số sao, nhận xét và tham chiếu ảnh nếu có.

### Response thành công

- Đánh giá sản phẩm được tiếp nhận.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Đơn chờ hoàn, ngoài thời hạn hoặc nội dung không hợp lệ.

### Quy tắc nghiệp vụ

- Chọn sao, viết nhận xét, tải ảnh; đơn đã giao không quá 15 ngày, không chờ hoàn hàng; lọc từ khóa nhạy cảm.
- Nguồn nêu 15 ngày và lọc từ khóa; cần chốt ảnh hưởng của trạng thái kinh doanh, media và gửi lặp.

### Đối chiếu thiết kế

- Xác định dòng được đánh giá trong đơn shop và không hiện đơn khác. Điều kiện đủ quyền đánh giá vẫn theo đặc tả và cần chốt. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=173-10548)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
