# S-055 Thiết lập, bắt đầu livestream

Trạng thái **CẦN XÁC NHẬN**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-055](../../specs/functions.md#L331)                                                                                    |
| Tham chiếu nghiệp vụ       | U16; 1.137                                                                                                                |
| Actor                      | Người bán                                                                                                                 |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/livestreams`<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/start` |
| Xác thực và quyền truy cập | Đề xuất dùng Bearer access token và kiểm tra quyền người bán trên tài khoản, gian hàng hoặc tài nguyên liên quan.         |

### Request

- Thông tin phiên và ảnh bìa, streamId khi bắt đầu.

### Response thành công

- Phiên phát và trạng thái bắt đầu.
- Schema và mã HTTP cần chốt trong TypeSpec.

### Lỗi

- Thiếu trường hoặc phiên chưa sẵn sàng.

### Quy tắc nghiệp vụ

- Nhập thông tin/ảnh bìa, kiểm tra trường bắt buộc và bắt đầu phiên phát.
- Chốt provider, trạng thái và phạm vi tính năng cho người xem.

### Đối chiếu thiết kế

- Màn người mua có phiên live và bình luận; sản phẩm ghim phải công khai và thuộc gian hàng. API người xem và provider xem R-10. [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha?node-id=158-16306)
- [Ma trận tương thích và các điểm cần review](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

### Liên kết triển khai

- Chưa có operation TypeSpec, handler và kiểm thử HTTP cho chức năng này.
