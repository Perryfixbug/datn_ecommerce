# S-057 Quản lý bình luận livestream

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ) và [R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

| Trường                     | Nội dung                                                                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-057](../../specs/functions.md#L333)                                                                                                                                        |
| Tham chiếu nghiệp vụ       | U16; 1.137                                                                                                                                                                    |
| Actor                      | Người bán                                                                                                                                                                     |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments/stream` (SSE)<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments/{commentId}/hide` |
| Xác thực và quyền truy cập | Bearer access token vai trò người bán; gian hàng phải thuộc người bán trong phiên (`findOwnedStore`), sai chủ trả 404.                                                        |

### Request

- Nhận: không có tham số; mở bằng `EventSource` qua proxy Next của kênh người bán (proxy gắn access token từ cookie).

### Response thành công

- `200 text/event-stream` với các sự kiện như [C-069](../shop/C069-livestream-comments.md). Điểm khác:
  - Snapshot đầu luồng gồm cả bình luận đã ẩn, kèm `hidden: true`.
  - Sự kiện `hide` chỉ đánh dấu, không gỡ khỏi màn hình.
  - Phiên đã kết thúc thì luồng chỉ gửi `end`.
- `204` khi ẩn.

### Lỗi

- `400`: `streamId` hoặc `commentId` sai định dạng.
- `404`: gian hàng hoặc phiên không thuộc người bán.

### Quy tắc nghiệp vụ

- Bình luận không lưu database (R-26): API thêm `commentId` vào danh sách đã ẩn trong Redis rồi phát sự kiện `hide` để mọi người xem gỡ bình luận.
- Ẩn là thao tác một chiều. Ẩn lại, hoặc ẩn `commentId` không còn trong 50 bình luận gần nhất, vẫn trả `204`.
- Sau buổi live không còn danh sách bình luận. Lịch sử phiên chỉ có số bình luận (`commentCount`).

### Giao diện

- Khối "Bình luận" trong phòng điều khiển: nút ẩn trên từng bình luận, bình luận đã ẩn gạch ngang.
- Luồng bị đóng hẳn (ví dụ access token hết hạn) thì làm mới phiên đăng nhập rồi thử lại tối đa 3 lần.

### Liên kết triển khai

- TypeSpec: [`seller-livestreams.tsp`](../../../packages/api-spec/typespec/seller-livestreams.tsp).
- Backend: [`live-chat.service.ts`](../../../apps/api/src/modules/livestreams/live-chat.service.ts), [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/seller/tests/unit/seller-livestream-*.test.ts(x)`.
