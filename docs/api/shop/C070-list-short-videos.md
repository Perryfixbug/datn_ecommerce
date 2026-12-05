# C-070 Xem danh sách video ngắn

Trạng thái **ĐÃ LÀM**. Mã bổ sung cho phía người xem video ngắn do người bán đăng (S-051–S-054) theo [R-10](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026); chưa có dòng tương ứng trong `specs/functions.md`.

| Trường                     | Nội dung                                        |
| -------------------------- | ----------------------------------------------- |
| Actor                      | Khách và người mua                              |
| Method/path                | `GET /api/v1/short-videos?storeId&cursor&limit` |
| Xác thực và quyền truy cập | Công khai.                                      |

### Request

- `storeId` (tùy chọn): chỉ video của một gian hàng.
- `cursor`, `limit` (1–50, mặc định 20): phân trang theo cursor.

### Response thành công

- `200` `{ nextCursor, items }`. Mỗi video gồm tiêu đề, mô tả, URL video, ảnh bìa, thời điểm đăng, gian hàng và sản phẩm gắn kèm.

### Lỗi

- `400`: `storeId`, `cursor` hoặc `limit` sai.

### Quy tắc nghiệp vụ

- Video mới đăng trước (`createdAt` rồi `idVideo` giảm dần).
- Chỉ trả video của gian hàng công khai; gian hàng tạm đóng, bị khóa hoặc chưa duyệt không xuất hiện.
- Sản phẩm gắn kèm chỉ gồm sản phẩm đang `Hien`, chưa xóa và không bị từ chối kiểm duyệt, giữ thứ tự người bán đặt.

### Giao diện

- Video ngắn nằm chung feed `/live` với livestream (xem [C-067](C067-list-livestreams.md)): trộn ngẫu nhiên cùng các phiên đang phát, bỏ video đã xem trong lượt; khi không còn mục chưa xem thì tải thêm theo cursor. Mục "Mẹo hay" dưới trình phát gợi ý 3 video kế tiếp (không trùng). `/videos?storeId=` chuyển về `/live?storeId=`.
- Trang gian hàng có mục "Video của gian hàng" (6 video mới nhất) và liên kết "Xem tất cả" tới feed của gian hàng.

### Liên kết triển khai

- TypeSpec: [`shop-short-videos.tsp`](../../../packages/api-spec/typespec/shop-short-videos.tsp).
- Backend: [`apps/api/src/modules/shop-short-videos/`](../../../apps/api/src/modules/shop-short-videos/).
- Kiểm thử: [`apps/api/test/shop-short-videos.spec.ts`](../../../apps/api/test/shop-short-videos.spec.ts); UI: [`video-components.test.tsx`](../../../apps/storefront/tests/unit/video-components.test.tsx).
