# C-013 Xem sản phẩm gợi ý

Trạng thái **ĐÃ LÀM**. Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Mã chức năng               | [C-013](../../specs/functions.md#L137)                                                                        |
| Tham chiếu nghiệp vụ       | YC; 1.23                                                                                                      |
| Actor                      | Khách truy cập hoặc người mua                                                                                 |
| Method/path                | `GET /api/v1/products/recommendations`<br>`POST /api/v1/products/{productId}/views`                           |
| Xác thực và quyền truy cập | `NoAuth \| BearerAuth`. Chỉ người mua đăng nhập có lịch sử cá nhân; khách dùng danh sách vừa xem trong phiên. |

### Request

- `GET /recommendations`:
  - `productId` (tùy chọn): sản phẩm đang xem, là ngữ cảnh chính;
  - `recentProductIds` (tùy chọn): tối đa 20 ID vừa xem, mới nhất trước, phân tách bằng dấu phẩy;
  - `limit`: 1–30, mặc định 12.
- `POST /{productId}/views`: không có body.

### Response thành công

- `GET`: `200` `{ items: ProductCard[] }` theo thứ tự xếp hạng, có thể rỗng. Chỉ gồm sản phẩm công khai còn hàng. Sản phẩm trong ngữ cảnh bị loại.
- `POST`: `204`.
  - Người mua: tăng `soLan` và cập nhật `xemLanCuoi` trong `LuotXemSanPham`.
  - Khách và vai trò khác: không ghi gì.

### Lỗi

- `400`: ID, `recentProductIds` hoặc `limit` sai định dạng.
- `401`: gửi token sai.
- `404` (chỉ `POST`): sản phẩm không công khai.
- Sản phẩm ngữ cảnh không công khai thì bị bỏ qua; nếu không còn ngữ cảnh nào thì dùng danh sách của người mua, danh sách phổ biến của model rồi sản phẩm mới nhất.

### Quy tắc nghiệp vụ

Model quyết định chính, luật nghiệp vụ chỉ tinh chỉnh; cài trong `apps/api/src/modules/shop-catalog/recommendation-scoring.ts`.

1. **Ngữ cảnh:** sản phẩm đang xem, rồi `recentProductIds` (giỏ hàng, vừa xem), rồi lịch sử người mua (đã mua trừ đơn hủy, đang trong giỏ, đã xem; mới nhất trước). Phần tử thứ $k$ có trọng số $w_k = 0{,}8^k$; tối đa 20 phần tử.
2. **Điểm model** (pipeline `ml/`, model `weighted_hybrid`: LightFM-WARP + Popularity, điểm 0–1):
   - theo ngữ cảnh: $$M(j) = \frac{\sum_k w_k\,\text{Model}_{i_k}(j)}{\sum_k w_k}$$ trên các sản phẩm ngữ cảnh có danh sách tương tự (cosine embedding LightFM); vắng mặt trong một danh sách tính 0;
   - theo người mua: $M(j) = \text{Model}_{\text{người mua}}(j)$, đã gồm $\alpha\cdot\text{LightFM} + (1-\alpha)\cdot\text{Phổ biến}$ theo độ dài lịch sử.
3. **Điểm cuối:**
   $$\text{Điểm}(j) = M(j) + b\,\frac{\sum_k w_k\,[j \text{ cùng danh mục con với } i_k]}{\sum_k w_k}$$
   - $b = 0{,}1$ là giá trị tạm: mỗi danh sách có 50 sản phẩm, hai hạng liền kề chênh trung bình khoảng 0,02, nên thưởng tối đa đẩy một sản phẩm lên khoảng 5 hạng. Cần chọn lại theo NDCG@10 khi có thử nghiệm offline.
   - Chỉ xét danh mục con (lá); danh mục gốc theo phòng quá rộng.
4. **Lấp chỗ theo thứ tự**, bỏ sản phẩm trùng, hết hàng, không công khai hoặc thuộc ngữ cảnh:
   1. danh sách theo ngữ cảnh, xếp theo Điểm;
   2. danh sách của người mua, xếp theo Điểm;
   3. sản phẩm cùng danh mục con với ngữ cảnh (thưởng cao rồi mới hơn trước);
   4. danh sách phổ biến của model (`popular` trong file ứng viên), cộng thưởng;
   5. sản phẩm mới nhất.
5. **Ô sản phẩm mới:** $\min(2, \lfloor\text{limit}/4\rfloor)$ ô cuối dành cho sản phẩm đăng trong 30 ngày chưa có danh sách trong model, ưu tiên cùng danh mục với ngữ cảnh, để sản phẩm mới có cơ hội được mua và vào model ở lần train sau. Thiếu thì trả ô cho thứ tự ở bước 4.
6. Hai sản phẩm bằng điểm thì sản phẩm mới hơn đứng trước.

- **Nạp model:** API đặt `RECOMMENDATION_S3_URI`, đọc lại `latest.json` mỗi 10 phút, chỉ tải file ứng viên khi run đổi và kiểm tra kích thước, SHA-256. Request không chờ S3. Thiếu cấu hình hoặc không nạp được thì bỏ bước 4.1, 4.2, 4.4 (chỉ còn danh mục và sản phẩm mới). File của run cũ chưa có `popular` thì bỏ bước 4.4.
- **Dữ liệu và cache:** API chỉ giữ danh sách sản phẩm công khai (danh mục, ngày đăng, còn hàng) trong bộ nhớ, làm mới ở nền mỗi 5 phút; lịch sử chỉ đọc của người mua đang gọi, tối đa 20 dòng mỗi nguồn. Không còn nạp toàn bộ dòng đơn, giỏ và lượt xem.
- **Storefront:**
  - Lưu tối đa 20 ID vừa xem trong cookie first-party `anha-shop.recent` (30 ngày, `SameSite=Lax`). Cookie chỉ chứa ID sản phẩm công khai.
  - Server Component gửi cookie này và token người mua. Token hết hạn thì gọi lại như khách.
  - Proxy chỉ mở `POST v1/products/{id}/views` cho khách và gắn token khi có phiên.
  - Proxy gắn token người mua cho `GET v1/products/recommendations`; API trả 401 vì token hết hạn thì proxy gọi lại như khách, nên client không bị đẩy về trang đăng nhập.
  - Mục "Sản phẩm bạn đã xem" (hồ sơ, giỏ hàng, chi tiết sản phẩm) đọc tối đa 8 ID từ cookie và lấy chi tiết từng sản phẩm qua `GET /products/{productId}`; sản phẩm 404 bị bỏ qua, không thêm API mới.
  - Giỏ hàng gửi sản phẩm đang trong giỏ làm ngữ cảnh đầu tiên (trước danh sách vừa xem, tối đa 20 ID); API loại ID ngữ cảnh nên không gợi ý lại món đã có trong giỏ.

### Liên kết triển khai

- TypeSpec: `packages/api-spec/typespec/shop-catalog.tsp` (`listRecommendations`, `recordProductView`).
- API:
  - `apps/api/src/modules/shop-catalog/recommendation.service.ts`, `recommendation-scoring.ts`, `recommendation-candidates.service.ts`;
  - pipeline train: `ml/src/furniture_recommendation/production/`, hướng dẫn `ml/sagemaker/README.md`;
  - migration `20261207000000_product_views`.
- Storefront:
  - `apps/storefront/lib/recommendations.ts`, `lib/recent-products.ts`;
  - `components/shop/product-view-tracker.tsx`.
- Kiểm thử:
  - `apps/api/test/recommendation-scoring.spec.ts`, `recommendation-service.spec.ts`, `recommendation-candidates.spec.ts`, `apps/api/test/shop-catalog.spec.ts`;
  - `ml/tests/test_hybrid_serving.py` (danh sách phổ biến);
  - `apps/storefront/tests/unit/recent-products.test.tsx`, `proxy-access.test.ts`.
