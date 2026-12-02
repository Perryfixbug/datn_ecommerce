# Phí giao GHN

Anhà dùng **API tính phí của GHN** cho từng đơn shop khi checkout, bằng **một tài khoản và một shop GHN của sàn**. Hệ thống không tạo shop GHN riêng cho từng cửa hàng. Địa chỉ lấy hàng của cửa hàng nằm trong Anhà (`CuaHang`) và được gửi kèm mỗi lần tính phí, nên cửa hàng đổi địa chỉ không cần thao tác gì bên GHN. Mã nguồn ở `apps/api/src/modules/shipping/`.

## Cấu hình

Đặt trong `apps/api/.env` (mẫu ở `.env.example`, không commit giá trị thật):

| Biến          | Ý nghĩa                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `GHN_API_URL` | Gốc API. Mặc định là môi trường thử `https://dev-online-gateway.ghn.vn`; môi trường thật là `https://online-gateway.ghn.vn`. |
| `GHN_TOKEN`   | Token API của tài khoản GHN.                                                                                                 |
| `GHN_SHOP_ID` | Shop GHN của sàn, gửi trong header `ShopId`.                                                                                 |

Thiếu `GHN_TOKEN` hoặc `GHN_SHOP_ID` thì API vẫn chạy, nhưng báo giá checkout trả `503 SHIPPING_UNAVAILABLE` và người mua chưa đặt được đơn.

## Địa chỉ mới 2 cấp

Request tính phí (`POST /shiip/public-api/v2/shipping-order/fee`) dùng địa chỉ mới (tỉnh + phường/xã, sau sáp nhập 01/07/2025) cho cả nơi gửi lẫn nơi nhận:

- `is_new_from_address: true`, `from_ward_id_v2`, `from_address_v2` cho nơi gửi;
- `is_new_to_address: true`, `to_ward_id_v2`, `to_address_v2` cho nơi nhận.

`*_ward_id_v2` là `_id` xã trong danh mục mới của GHN (`v3/master-data/province/all`, `v3/master-data/ward/all-by-province-id`). Tên tỉnh/xã của Anhà được đổi sang `_id` này bằng so khớp tên: bỏ dấu, gộp "Hoà/Hòa", bỏ tiền tố "Tỉnh/Thành phố/Phường/Xã", có dùng `extension_names` của GHN. Danh mục được cache 24 giờ.

## Cách tính

- **Ghép kiện cho mỗi đơn shop**, dựa trên khối lượng và kích thước đóng gói của từng biến thể (`BienThe.khoiLuong` tính bằng gram; `chieuDai`, `chieuRong`, `chieuCao` tính bằng cm):
  - khối lượng: cộng `khối lượng × số lượng`;
  - dài, rộng: lấy giá trị lớn nhất;
  - cao: cộng `cao × số lượng`, tối đa 200 cm mỗi cạnh.
- **Loại dịch vụ**: từ 20 kg dùng dịch vụ hàng nặng (`service_type_id = 5`, kèm danh sách kiện); dưới 20 kg dùng hàng nhẹ (`2`).
- **Khai giá bảo hiểm**: bằng giá trị hàng, tối đa 5.000.000 ₫.
- **Cache phí**: lưu 30 phút theo (xã gửi, xã nhận, kiện, dịch vụ). Nhờ vậy đổi voucher hay đặt đơn không gọi lại GHN, và phí giữ ổn định trong thời hạn báo giá.
- **Lỗi**: GHN lỗi, từ chối dữ liệu hoặc không khớp được địa chỉ đều trả `503 SHIPPING_UNAVAILABLE` kèm lý do; storefront hiện lý do và nút thử lại.

## Chưa làm

Tạo vận đơn, theo dõi trạng thái giao và thời gian giao dự kiến.
