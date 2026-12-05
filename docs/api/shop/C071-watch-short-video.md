# C-071 Xem video ngắn

Trạng thái **ĐÃ LÀM**. Mã bổ sung cho phía người xem video ngắn theo [R-10](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026); chưa có dòng tương ứng trong `specs/functions.md`.

| Trường                     | Nội dung                             |
| -------------------------- | ------------------------------------ |
| Actor                      | Khách và người mua                   |
| Method/path                | `GET /api/v1/short-videos/{videoId}` |
| Xác thực và quyền truy cập | Công khai.                           |

### Response thành công

- `200` một video với cùng cấu trúc phần tử của [C-070](C070-list-short-videos.md).

### Lỗi

- `400`: `videoId` không phải số.
- `404 NOT_FOUND`: video không tồn tại, đã bị gỡ hoặc thuộc gian hàng không công khai.

### Quy tắc nghiệp vụ

- Cùng quy tắc hiển thị gian hàng và sản phẩm với C-070.

### Giao diện

- `/videos/[videoId]`: mở feed "Livestream & Video" tại video này: trình phát 16:9 (tự phát, tắt tiếng), tiêu đề, gian hàng, ngày đăng, mô tả và sản phẩm gắn kèm dẫn tới trang sản phẩm. Video cũ ngoài trang đầu được chèn vào đầu nhóm video.
- Trình duyệt không phát được video (định dạng hoặc CSP `media-src`) thì hiện thông báo kèm liên kết mở video trong tab mới.

### Liên kết triển khai

- TypeSpec: [`shop-short-videos.tsp`](../../../packages/api-spec/typespec/shop-short-videos.tsp).
- Backend: [`apps/api/src/modules/shop-short-videos/`](../../../apps/api/src/modules/shop-short-videos/).
- Kiểm thử: [`apps/api/test/shop-short-videos.spec.ts`](../../../apps/api/test/shop-short-videos.spec.ts); UI: [`video-components.test.tsx`](../../../apps/storefront/tests/unit/video-components.test.tsx).
