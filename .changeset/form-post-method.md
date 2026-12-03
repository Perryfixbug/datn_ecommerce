---
"storefront": patch
"seller": patch
"admin": patch
---

Mọi form (trừ ô tìm kiếm) gửi bằng `method="post"`: nếu bấm gửi trước khi trang hydrate, trình duyệt không còn đưa email/mật khẩu và dữ liệu cá nhân lên URL.
