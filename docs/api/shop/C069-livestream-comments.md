# C-069 Bình luận livestream

Trạng thái **ĐÃ LÀM**. Mã bổ sung cho phía người xem livestream theo [R-10 và R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026); chưa có dòng tương ứng trong `specs/functions.md`.

| Trường                     | Nội dung                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| Actor                      | Khách và người mua                                                                                    |
| Method/path                | `GET /api/v1/livestreams/{streamId}/comments?after`<br>`POST /api/v1/livestreams/{streamId}/comments` |
| Xác thực và quyền truy cập | Đọc công khai; gửi cần Bearer access token vai trò người mua.                                         |

### Request

- Đọc: `after` như S-057.
- Gửi: `content` 1–200 ký tự, có ít nhất một ký tự không phải khoảng trắng.

### Response thành công

- `200` bình luận chưa bị ẩn, cũ → mới; tên người bình luận đã che, không trả email.
- `201` bình luận vừa gửi.

### Lỗi

- `401`/`403`: chưa đăng nhập hoặc không phải người mua.
- `409 LIVESTREAM_NOT_LIVE`: phiên không còn phát.
- `429 TOO_MANY_REQUESTS`: gửi quá 1 bình luận mỗi 2 giây (khóa Redis theo người mua).

### Quy tắc nghiệp vụ

- Chỉ bình luận khi phiên `DangPhat`. Polling 2 giây theo `after`, không dùng WebSocket.

### Giao diện

- Khung bình luận cạnh trình phát; khách thấy link đăng nhập quay lại đúng phiên.

### Liên kết triển khai

- TypeSpec: [`shop-livestreams.tsp`](../../../packages/api-spec/typespec/shop-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/storefront/tests/unit/live-*.test.ts(x)`.
