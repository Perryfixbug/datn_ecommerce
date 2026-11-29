# Mail và queue nền

MailModule cung cấp MailService.send({ to, subject, text, html? }) qua SMTP.
QueueModule cung cấp QueueService.enqueueMail(message); BullMQ lưu job trong Redis và worker gửi bằng MailService. Module nghiệp vụ cần gửi mail import QueueModule và gọi enqueueMail sau khi transaction đã commit. Không gọi trực tiếp từ controller và không đưa mật khẩu hoặc mã OTP vào log.

Để bật tính năng, cấu hình SMTP_HOST, SMTP_PORT, SMTP_FROM trong apps/api/.env; SMTP_USER và SMTP_PASSWORD phải có cả hai hoặc không có cả hai. Cổng 465 dùng TLS ngay từ đầu, các cổng khác bắt buộc STARTTLS. REDIS_URL dùng chung địa chỉ Redis hiện có nhưng BullMQ tạo kết nối riêng. Import QueueModule tại module nghiệp vụ cần dùng; API hiện không tự gửi mail trong các luồng cũ và vẫn khởi động bình thường khi chưa cấu hình SMTP.

Job gửi mail thử tối đa 3 lần với backoff lũy thừa 1 giây; thành công được xóa, job thất bại cuối cùng được giữ lại để kiểm tra. Worker chạy trong tiến trình Nest của module import; cần đảm bảo tiến trình luôn hoạt động. Queue có cơ chế gửi ít nhất một lần: nếu SMTP đã nhận mail nhưng worker mất kết nốiestrước khi xác nhận job, mail có thể được gửi trùng. Không dùng trực tiếp cho mã xác thực hoặc thông báo đòi hỏi exactly-once nếu chưa có chính sách idempotency.
