# C-067 Xem danh sách livestream

Trạng thái **ĐÃ LÀM**. Mã bổ sung cho phía người xem livestream theo [R-10 và R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026); chưa có dòng tương ứng trong `specs/functions.md`.

| Trường                     | Nội dung                                       |
| -------------------------- | ---------------------------------------------- |
| Actor                      | Khách và người mua                             |
| Method/path                | `GET /api/v1/livestreams?storeId&cursor&limit` |
| Xác thực và quyền truy cập | Công khai.                                     |

### Request

- `storeId` (tùy chọn): chỉ phiên của một gian hàng; `cursor`, `limit` phân trang.

### Response thành công

- `200` các phiên `DangPhat` của gian hàng công khai: tiêu đề, ảnh bìa, lượt xem, thời điểm bắt đầu, gian hàng.

### Lỗi

- `400`: tham số phân trang sai.

### Quy tắc nghiệp vụ

- Không trả phiên `ChuanBi`, `DaKetThuc` hoặc của gian hàng không công khai. Trạng thái từ máy chủ media được làm mới (cache 10 giây) trước khi trả.

### Giao diện

- `/live`: lưới phiên đang phát. Mục "Livestream" trên đầu trang dẫn tới đây. Trang gian hàng hiện huy hiệu "Đang live" khi gian hàng có phiên đang phát.

### Liên kết triển khai

- TypeSpec: [`shop-livestreams.tsp`](../../../packages/api-spec/typespec/shop-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/storefront/tests/unit/live-*.test.ts(x)`.
