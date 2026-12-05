---
"storefront": minor
"seller": minor
---

Bình luận livestream chuyển sang Server-Sent Events: bình luận mới, bình luận bị ẩn và tín hiệu kết thúc phiên được đẩy ngay tới người xem và phòng điều khiển, không còn polling. API phát qua Redis pub/sub và không lưu bình luận vào database (chỉ giữ số bình luận); người vào muộn thấy 50 bình luận gần nhất, sau buổi live không xem lại được bình luận. Tên người bình luận hiển thị dạng rút gọn: tên gọi + chữ đầu họ và tên đệm (Ngô Thành Trung → TrungNT). Video ngắn không có bình luận.
