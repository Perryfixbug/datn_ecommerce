# S-055 Thiết lập, bắt đầu livestream

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ) và [R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

| Trường                     | Nội dung                                                                                                                                                                                                                                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-055](../../specs/functions.md#L331)                                                                                                                                                                                                                                                                                |
| Tham chiếu nghiệp vụ       | U16; 1.137                                                                                                                                                                                                                                                                                                            |
| Actor                      | Người bán                                                                                                                                                                                                                                                                                                             |
| Method/path                | `GET /api/v1/seller/stores/{storeId}/livestreams`<br>`POST /api/v1/seller/stores/{storeId}/livestreams`<br>`GET /api/v1/seller/stores/{storeId}/livestreams/{streamId}`<br>`GET /api/v1/seller/stores/{storeId}/livestreams/{streamId}/ingest`<br>`POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/start` |
| Xác thực và quyền truy cập | Bearer access token vai trò người bán; gian hàng phải thuộc người bán trong phiên (`findOwnedStore`), sai chủ trả 404.                                                                                                                                                                                                |

### Request

- Tạo phiên: `title` (1–150 ký tự), `coverImageUrl` (URL ảnh bìa đã tải lên, purpose `video-cover`), `source` (`OBS` | `Camera`), `productIds` (tối đa 20).
- Bắt đầu: chỉ `streamId` trên path.

### Response thành công

- `201` phiên ở trạng thái `ChuanBi`; `GET …/ingest` trả `rtmpUrl`, `streamKey` (cho OBS), `whipUrl`, `publishUser`, `publishPassword` (cho camera trình duyệt) và cấu hình phát 1280×720, 30 fps, 3.500 kbps.
- `200` khi bắt đầu: phiên chuyển `DangPhat`, ghi `startedAt`.

### Lỗi

- `400`: trường sai, sản phẩm không thuộc gian hàng, đã xóa, không `Hien` hoặc bị từ chối kiểm duyệt.
- `409 STORE_NOT_SELLING`: gian hàng chưa được duyệt hoặc không hoạt động.
- `409 LIVESTREAM_ALREADY_OPEN`: gian hàng đã có phiên chưa kết thúc.
- `409 STREAM_NOT_RECEIVED`: máy chủ media chưa nhận được luồng khi bấm bắt đầu.
- `409 STREAM_QUALITY_EXCEEDED`: luồng cao hơn 720p; hệ thống ngắt kết nối phát.
- `409 LIVESTREAM_ENDED`: lấy thông tin phát hoặc bắt đầu phiên đã kết thúc.
- `503 LIVESTREAM_UNAVAILABLE`: máy chủ chưa cấu hình `MEDIA_*` hoặc máy chủ media không phản hồi.

### Quy tắc nghiệp vụ

- Dùng MediaMTX tự vận hành cùng máy chủ API (xem [`apps/api/mediamtx/README.md`](../../../apps/api/mediamtx/README.md)). Mỗi phiên có đường dẫn `live<streamId>` và stream key riêng (`khoaPhat`, lưu trong DB); MediaMTX gọi hook `POST /api/v1/media/auth` để kiểm tra key khi phát.
- Mỗi gian hàng chỉ một phiên chưa kết thúc (index duy nhất có điều kiện trong DB).
- Người bán luôn phát 720p; máy chủ media chép thẳng luồng 720p (`live<id>_hd`) và chuyển mã ra 480p (`live<id>_sd`) bằng ffmpeg để người xem tự chọn.
- Chỉ chủ gian hàng lấy được stream key qua `GET …/ingest`. Phiên đã kết thúc thì hook từ chối mọi lần phát lại bằng key đó.
- Đang phát mà máy chủ media báo mất tín hiệu quá 2 phút thì phiên tự kết thúc. Trạng thái và lượt xem đọc từ API MediaMTX, cache 10 giây mỗi phiên.

### Giao diện

- `/livestreams`: lịch sử phiên và nút tạo. `/livestreams/new`: form tạo. `/livestreams/{streamId}`: phòng điều khiển.
- OBS: Server URL (RTMP), stream key (ẩn/hiện, sao chép) và cấu hình gợi ý (x264 baseline, tắt B-frame); bấm "Bắt đầu" sau khi OBS đã phát.
- Camera: WebRTC gốc của trình duyệt (WHIP, ưu tiên H264), chọn camera/micro, xem trước rồi phát; tự gọi API bắt đầu và thử lại 5 lần mỗi 3 giây khi máy chủ media chưa nhận luồng.

### Liên kết triển khai

- TypeSpec: [`seller-livestreams.tsp`](../../../packages/api-spec/typespec/seller-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/seller/tests/unit/seller-livestream-*.test.ts(x)`.
