# S-058 Kết thúc livestream

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Seller API](../seller-api.md#tổng-quan-tiến-độ) và [R-26](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026).

| Trường                     | Nội dung                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [S-058](../../specs/functions.md#L334)                                                                                 |
| Tham chiếu nghiệp vụ       | U16; 1.137                                                                                                             |
| Actor                      | Người bán                                                                                                              |
| Method/path                | `POST /api/v1/seller/stores/{storeId}/livestreams/{streamId}/end`                                                      |
| Xác thực và quyền truy cập | Bearer access token vai trò người bán; gian hàng phải thuộc người bán trong phiên (`findOwnedStore`), sai chủ trả 404. |

### Request

- Chỉ `streamId` trên path.

### Response thành công

- `200` phiên `DaKetThuc` với `endedAt`, lượt xem cao nhất và tổng bình luận.

### Lỗi

- `409 LIVESTREAM_ENDED`: phiên đã kết thúc.
- `503 LIVESTREAM_UNAVAILABLE`: máy chủ chưa cấu hình `MEDIA_*` hoặc máy chủ media không phản hồi.

### Quy tắc nghiệp vụ

- Gọi `StopStream`, sau đó xóa và tạo lại stream key của kênh để OBS tự kết nối lại cũng không phát tiếp được.
- Không lưu video sau buổi live (ngoài phạm vi bản dev).

### Giao diện

- Nút "Kết thúc live" có hộp xác nhận. Chế độ Camera dừng phát và tắt thiết bị khi phiên kết thúc.

### Liên kết triển khai

- TypeSpec: [`seller-livestreams.tsp`](../../../packages/api-spec/typespec/seller-livestreams.tsp).
- Backend: [`apps/api/src/modules/livestreams/`](../../../apps/api/src/modules/livestreams/).
- Kiểm thử: [`apps/api/test/livestreams.spec.ts`](../../../apps/api/test/livestreams.spec.ts); UI: `apps/seller/tests/unit/seller-livestream-*.test.ts(x)`.
