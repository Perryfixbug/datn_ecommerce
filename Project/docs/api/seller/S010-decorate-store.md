# S-010 Trang trí cửa hàng

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-010](../../specs/functions.md#L251)                                                                            |
| Tham chiếu nghiệp vụ       | U14; 1.81                                                                                                         |
| Actor                      | Người bán                                                                                                         |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/appearance`<br>`PATCH /api/v1/seller/stores/{storeId}/appearance`            |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan. |

### Hợp đồng API

GET trả cấu hình `desktop`, `mobile` và `categoryIds`. PATCH lưu từng trường được gửi, gồm mã mẫu bìa, ảnh bìa, tối đa 10 banner và 4 sản phẩm nổi bật trên mỗi thiết bị. Sản phẩm phải thuộc cửa hàng, ID duy nhất trong mỗi thiết bị và thứ tự được giữ nguyên. Cấu hình được lưu trực tiếp cho Seller; vòng đời xem trước và xuất bản sang giao diện Người mua vẫn cần review.

### Đối chiếu thiết kế

- Đề xuất cấu hình desktop/mobile, mẫu bìa, banner và tối đa bốn sản phẩm nổi bật. Quy tắc công bố/xem trước và media cần chốt. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-14498)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

[TypeSpec](../../../packages/api-spec/typespec/seller-account.tsp) và [kiểm thử HTTP](../../../apps/api/test/seller-stores.spec.ts).
