---
"api": minor
"storefront": minor
"admin": patch
---

Giai đoạn 1 (người mua): thêm hợp đồng TypeSpec cho toàn bộ luồng còn lại của người mua, người bán (R-12–R-24), migration `20261130000000_shop_seller_flows`, handler NestJS cho khám phá sản phẩm, giỏ hàng, checkout (COD, Ví Anhà, VNPay sandbox), đơn hàng, hoàn hàng, ví, đánh giá, nhắn tin, thông báo, khiếu nại; storefront nối các màn tương ứng với hook sinh tự động và thêm trang tìm kiếm, trang shop, tin nhắn, hồ sơ khiếu nại, ví, kết quả VNPay.
