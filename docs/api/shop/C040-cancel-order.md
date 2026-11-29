# C-040 Hủy đơn hàng

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-040](../../specs/functions.md#L179)                                                                                     |
| Tham chiếu nghiệp vụ       | U9; 1.55                                                                                                                   |
| Actor                      | Người mua                                                                                                                  |
| Method/path                | `POST /api/v1/orders/{orderId}/stores/{storeId}/cancellation`                                                              |
| Xác thực và quyền truy cập | Đề xuất yêu cầu Bearer access token và quyền người mua. Lấy người mua từ phiên và kiểm tra quyền với tài nguyên liên quan. |

### Request

- orderId, storeId và lý do hủy.

### Response thành công

- Đơn sau hủy và trạng thái hoàn tiền nếu áp dụng.
- Schema và mã HTTP sẽ được xác định khi chốt hợp đồng TypeSpec.

### Lỗi

- Trạng thái không cho hủy hoặc có thao tác đồng thời.

### Quy tắc nghiệp vụ

- Thao tác theo cặp `orderId`/`storeId` và phải có lý do. Backend kiểm tra quyền sở hữu và trạng thái tại thời điểm ghi. Chỉ xử lý khoản tiền và tồn của đơn shop bị hủy. Ranh giới trạng thái được hủy cần chốt.

### Đối chiếu thiết kế

- Thao tác nhắm vào đơn shop. Đồng bộ trạng thái với xác nhận/từ chối của Seller. Ranh giới hủy và tác động phí/hoàn tiền xem R-03–R-04. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=173-10517)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
