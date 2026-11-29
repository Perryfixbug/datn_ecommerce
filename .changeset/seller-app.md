---
"seller": minor
"storefront": minor
---

Tách kênh người bán khỏi storefront thành ứng dụng Next.js riêng `apps/seller` (cổng 3001): tuyến ở gốc (`/`, `/products`, `/orders`…), phiên riêng `anha-seller.*` qua `/api/seller-session` (chỉ nhận vai trò NguoiBan), trang đăng nhập/đăng ký/quên mật khẩu người bán. Storefront bỏ màn hình người bán, liên kết "Kênh người bán" sang `NEXT_PUBLIC_SELLER_URL`, chuyển hướng `/seller/*` và `?role=seller` cũ sang ứng dụng mới, tài khoản người bán đăng nhập ở storefront được dẫn sang kênh người bán.
