# S-053 Cập nhật voucher

Trạng thái **BỎ KHỎI THIẾT KẾ** theo [R-21](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026): voucher không sửa sau khi tạo. Muốn đổi điều kiện thì kết thúc voucher hiện tại ([S-054](S054-end-voucher.md)) rồi tạo voucher mới ([S-052](S052-create-voucher.md)). Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ).

| Trường               | Nội dung                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| Mã chức năng         | [S-053](../../specs/functions.md#L329)                                                                        |
| Tham chiếu nghiệp vụ | U16; 1.136; R-21                                                                                              |
| Actor                | Người bán                                                                                                     |
| Method/path          | Không có. `PATCH /api/v1/seller/stores/{storeId}/vouchers/{voucherId}` đã bị gỡ khỏi hợp đồng.                |
| Operation            | Không có. `StoreVouchers.update` và model `VoucherUpdate` đã bị xóa; hook `useStoreVouchersUpdate` không còn. |

### Quy tắc nghiệp vụ

- Voucher bất biến sau khi tạo để mức giảm đã áp cho đơn và checkout đang mở không thay đổi ngầm.
- Thay thế: S-054 kết thúc sớm voucher (gọi lặp trả trạng thái hiện tại), sau đó S-052 tạo voucher mới. Mã voucher duy nhất theo từng gian hàng (R-21), nên muốn dùng lại cùng mã thì cần chốt thêm cách xử lý mã của voucher đã kết thúc.
- `GET /api/v1/seller/stores/{storeId}/vouchers/{voucherId}` (`StoreVouchers.getVoucher`) vẫn dùng để xem chi tiết, chỉ đọc.

### Liên kết triển khai

- [TypeSpec `seller-vouchers.tsp`](../../../packages/api-spec/typespec/seller-vouchers.tsp): không còn operation cập nhật. Không cần handler NestJS.
