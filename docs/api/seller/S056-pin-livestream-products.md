# S-056 Gắn sản phẩm livestream

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ) và [R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

| Trường                     | Nội dung                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-056](../../specs/functions.md#L332)                                                                                 |
| Tham chiếu nghiệp vụ       | U16; 1.137                                                                                                             |
| Actor                      | Người bán                                                                                                              |
| Method/path                | `PUT /api/v1/seller/stores/{storeId}/livestreams/{streamId}/products`                                                  |
| Xác thực và quyền truy cập | Bearer access token vai trò người bán; gian hàng phải thuộc người bán trong phiên (`findOwnedStore`), sai chủ trả 404. |

### Request

- `productIds`: danh sách đầy đủ theo thứ tự hiển thị, tối đa 20.
- `pinnedProductId`: sản phẩm ghim, phải nằm trong `productIds`; `null` để bỏ ghim.

### Response thành công

- `200` phiên với danh sách sản phẩm và `pinnedProductId` mới.

### Lỗi

- `400`: quá 20 sản phẩm, sản phẩm ghim không nằm trong danh sách, sản phẩm không hợp lệ như S-055.
- `409 LIVESTREAM_ENDED`: phiên đã kết thúc.
- `503 LIVESTREAM_UNAVAILABLE`: máy chủ chưa cấu hình `MEDIA_*` hoặc máy chủ media không phản hồi.

### Quy tắc nghiệp vụ

- Thay toàn bộ danh sách trong một giao dịch. Người xem chỉ thấy sản phẩm còn công khai; sản phẩm bị ẩn sau khi gắn vẫn hiện với người bán kèm cảnh báo.

### Giao diện

- Khối "Sản phẩm trong phiên" của phòng điều khiển: ghim/bỏ ghim, bỏ khỏi phiên và thêm bằng bộ chọn sản phẩm dùng chung với video ngắn.

### Liên kết triển khai

- TypeSpec: [`seller-livestreams.tsp`](../../../packages/api-spec/typespec/seller-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/seller/tests/unit/seller-livestream-*.test.ts(x)`.
