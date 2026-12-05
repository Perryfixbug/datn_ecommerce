# C-069 Bình luận livestream

Trạng thái **ĐÃ LÀM**. Mã bổ sung cho phía người xem livestream theo [R-10 và R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026); chưa có dòng tương ứng trong `specs/functions.md`.

| Trường                     | Nội dung                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Actor                      | Khách và người mua                                                                                           |
| Method/path                | `GET /api/v1/livestreams/{streamId}/comments/stream` (SSE)<br>`POST /api/v1/livestreams/{streamId}/comments` |
| Xác thực và quyền truy cập | Nhận luồng công khai; gửi cần Bearer access token vai trò người mua.                                         |

### Request

- Nhận: không có tham số; mở bằng `EventSource`.
- Gửi: `content` 1–200 ký tự, có ít nhất một ký tự không phải khoảng trắng.

### Response thành công

- `200 text/event-stream`. Mỗi sự kiện có `data` là JSON:
  - `comment`: một bình luận `{ commentId, authorName, content, createdAt }`. Khi mở luồng, máy chủ gửi trước tối đa 50 bình luận gần nhất (bỏ bình luận đã ẩn), sau đó đẩy bình luận mới.
  - `hide`: `{ commentId }`, người bán vừa ẩn bình luận; giao diện gỡ khỏi màn hình.
  - `end`: phiên đã kết thúc; máy chủ đóng luồng. Phiên không còn phát thì luồng chỉ gửi `end`.
  - `ping`: giữ kết nối mỗi 20 giây.
- `201` bình luận vừa gửi; cùng bình luận đó được đẩy tới mọi người xem qua sự kiện `comment`.
- Tên người bình luận rút gọn thành tên gọi + chữ đầu của họ và tên đệm, viết hoa, bỏ dấu (giữ "Đ"), ví dụ "Ngô Thành Trung" → "TrungNT"; không trả họ tên đầy đủ hay email.

### Lỗi

- `400`: `streamId` sai định dạng.
- `404`: phiên không tồn tại hoặc chưa phát (`ChuanBi`).
- `401`/`403`: chưa đăng nhập hoặc không phải người mua (khi gửi).
- `409 LIVESTREAM_NOT_LIVE`: phiên không còn phát (khi gửi).
- `429 TOO_MANY_REQUESTS`: gửi quá 1 bình luận mỗi 2 giây (khóa Redis theo người mua).

### Quy tắc nghiệp vụ

- Chỉ bình luận khi phiên `DangPhat`.
- Bình luận **không lưu database**. API đẩy bình luận qua Redis pub/sub (kênh `live-chat:{id}:events`) tới mọi instance và giữ 50 bình luận gần nhất cùng danh sách đã ẩn trong Redis (TTL 12 giờ). Kết thúc phiên thì xóa các khóa này.
- Database chỉ giữ số bình luận (`PhienLive.soBinhLuan`) để thống kê.
- Người vào muộn chỉ thấy 50 bình luận gần nhất. Sau buổi live không xem lại được bình luận và không còn bằng chứng nội dung.

### Giao diện

- Khung "Chat trực tiếp" cạnh trình phát.
- Mất kết nối thì `EventSource` tự nối lại. Luồng bị đóng hẳn thì thử lại tối đa 3 lần, mỗi lần cách 3 giây, rồi báo mất kết nối.
- Khách thấy link đăng nhập quay lại đúng phiên.
- Phiên đã kết thúc thì báo bình luận không được lưu.

### Liên kết triển khai

- TypeSpec: [`shop-livestreams.tsp`](../../../packages/api-spec/typespec/shop-livestreams.tsp).
- Backend: [`live-chat.service.ts`](../../../apps/api/src/modules/livestreams/live-chat.service.ts), [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Hook dùng chung: [`use-live-comment-stream.ts`](../../../packages/ui/src/hooks/use-live-comment-stream.ts).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/storefront/tests/unit/live-*.test.ts(x)`.
