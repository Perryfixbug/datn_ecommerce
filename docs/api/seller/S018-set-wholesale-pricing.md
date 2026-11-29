# S-018 Thiết lập giá sỉ

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Mã chức năng               | [S-018](../../specs/functions.md#L264)                                                                       |
| Tham chiếu nghiệp vụ       | U11; 1.71                                                                                                    |
| Actor                      | Người bán                                                                                                    |
| Method/path                | `PUT /api/v1/seller/stores/{storeId}/products/{productId}/wholesale-prices`                                  |
| Xác thực và quyền truy cập | Yêu cầu Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

- PUT nhận `variantId`, `version` hiện tại và `tiers`. Mỗi bậc có `minQuantity`, `maxQuantity` tùy chọn và `unitPrice` là số VND nguyên dạng chuỗi.
- API thay toàn bộ bậc của biến thể đã chọn, sắp xếp theo số lượng tối thiểu và trả HTTP 200 cùng phiên bản mới. Gửi mảng rỗng để xóa giá sỉ. Bỏ `maxQuantity` nghĩa là không giới hạn trên.
- HTTP 400 nếu khoảng chồng nhau, giới hạn trên nhỏ hơn giới hạn dưới hoặc giá sỉ cao hơn giá lẻ. HTTP 404 khi biến thể không thuộc sản phẩm trong gian hàng sở hữu. HTTP 409 khi phiên bản đã thay đổi hoặc cửa hàng bị khóa.
- GET `/api/v1/seller/stores/{storeId}/products/{productId}` trả chi tiết sản phẩm cùng `variantId` và `version` để mở biểu mẫu. Các response chi tiết biến thể có thêm `wholesaleTiers`. Khi giảm giá lẻ, cần điều chỉnh hoặc xóa bậc giá sỉ đang vượt mức giá lẻ mới trước.

### Quy tắc tính giá khi checkout

Giá sỉ áp theo số lượng của cùng một biến thể. Nếu khớp một bậc, dùng đơn giá của bậc đó; nếu không khớp, dùng giá lẻ. Voucher đủ điều kiện được tính sau, trên số tiền hàng đã áp giá sỉ. Checkout vẫn áp dụng điều kiện, mức giảm tối đa và phạm vi của từng voucher.

Backend checkout sẽ thực thi quy tắc này khi các API thanh toán được triển khai.

[TypeSpec](../../../packages/api-spec/typespec/seller-products.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-products.spec.ts).
