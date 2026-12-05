---
"storefront": patch
"seller": patch
"admin": patch
---

Đổi trang tự cuộn lên đầu: bật `experimental.appNewScrollHandler` của Next (trình cuộn cũ bỏ qua khi phần tử đầu của trang là thẻ CSS đã đưa lên `<head>`) và thêm `data-scroll-behavior="smooth"` để tắt cuộn mượt trong lúc chuyển trang.
