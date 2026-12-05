# C-068 Xem livestream

Trạng thái **ĐÃ LÀM**. Mã bổ sung cho phía người xem livestream theo [R-10 và R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026); chưa có dòng tương ứng trong `specs/functions.md`.

| Trường                     | Nội dung                             |
| -------------------------- | ------------------------------------ |
| Actor                      | Khách và người mua                   |
| Method/path                | `GET /api/v1/livestreams/{streamId}` |
| Xác thực và quyền truy cập | Công khai.                           |

### Request

- `streamId` trên path.

### Response thành công

- `200` phiên `DangPhat` hoặc `DaKetThuc`: `playback` gồm `hdUrl` và `sdUrl` (URL WHEP, chỉ khi đang phát), lượt xem, gian hàng, sản phẩm còn công khai và sản phẩm đang ghim.

### Lỗi

- `404`: phiên không tồn tại, còn `ChuanBi` hoặc gian hàng không công khai.

### Quy tắc nghiệp vụ

- Trình phát dùng WebRTC gốc (WHEP), mặc định 720p, người xem tự chuyển sang 480p. MediaMTX chỉ cho đọc luồng khi phiên `DangPhat` và gian hàng công khai. Trang làm mới trạng thái mỗi 4 giây và dừng khi phiên kết thúc.

### Giao diện

- `/live/{streamId}`: trình phát, sản phẩm ghim có nút "Xem và mua", danh sách sản phẩm dẫn tới trang sản phẩm.

### Liên kết triển khai

- TypeSpec: [`shop-livestreams.tsp`](../../../packages/api-spec/typespec/shop-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/storefront/tests/unit/live-*.test.ts(x)`.
