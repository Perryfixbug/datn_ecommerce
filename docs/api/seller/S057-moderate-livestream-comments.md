# S-057 Quản lý bình luận livestream

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ) và [R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

| Trường                     | Nội dung                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-057](../../specs/functions.md#L333)                                                                                                                                 |
| Tham chiếu nghiệp vụ       | U16; 1.137                                                                                                                                                             |
| Actor                      | Người bán                                                                                                                                                              |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments?after`<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/comments/{commentId}/hide` |
| Xác thực và quyền truy cập | Bearer access token vai trò người bán; gian hàng phải thuộc người bán trong phiên (`findOwnedStore`), sai chủ trả 404.                                                 |

### Request

- `after`: `commentId` cuối đã nhận; bỏ trống lấy 50 bình luận mới nhất, có `after` lấy tối đa 100 bình luận sau đó.

### Response thành công

- `200` danh sách cũ → mới gồm cả bình luận đã ẩn (`hidden`). Tên người bình luận đã che.
- `204` khi ẩn.

### Lỗi

- `404`: bình luận không thuộc phiên.
- `503 LIVESTREAM_UNAVAILABLE`: máy chủ chưa cấu hình `MEDIA_*` hoặc máy chủ media không phản hồi.

### Quy tắc nghiệp vụ

- Ẩn là thao tác một chiều, ghi `anLuc`; người xem không còn thấy bình luận đó. Ẩn lại bình luận đã ẩn vẫn trả `204`.
- Giao diện làm mới bằng polling 2 giây theo `after`, không dùng WebSocket.

### Giao diện

- Khối "Bình luận" trong phòng điều khiển: nút ẩn trên từng bình luận, bình luận đã ẩn gạch ngang.

### Liên kết triển khai

- TypeSpec: [`seller-livestreams.tsp`](../../../packages/api-spec/typespec/seller-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/seller/tests/unit/seller-livestream-*.test.ts(x)`.
