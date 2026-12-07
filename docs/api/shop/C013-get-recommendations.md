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
- Sản phẩm ngữ cảnh không công khai thì bị bỏ qua; nếu không còn ngữ cảnh nào thì chỉ xếp theo độ phổ biến.

### Quy tắc nghiệp vụ

Điểm lai, cài trong `apps/api/src/modules/shop-catalog/recommendation-scoring.ts`:

1. **Nội dung:**
   $$\text{sim}_c(i,j) = 0{,}3\,[\text{danh mục}] + 0{,}3\cos(\text{TF-IDF}) + 0{,}2\,J(\text{thuộc tính}) + 0{,}2\,e^{-|\ln p_i-\ln p_j|/0{,}5}$$
   - Danh mục: cùng danh mục được 1, cùng nhánh cha được 0,5.
   - TF-IDF tính trên tên, danh mục và thẻ (bỏ dấu).
   - Jaccard tính trên thẻ và thông số.
2. **Shrinkage CF ↔ nội dung:**
   $$s(i,j) = \lambda\,\frac{n_{ij}}{\sqrt{|U_i||U_j|}} + (1-\lambda)\,\text{sim}_c,\quad \lambda=\frac{n_{ij}}{n_{ij}+10}$$
   - $n_{ij}$ là số người mua đã mua, thêm giỏ hoặc xem cả hai sản phẩm.
   - Sản phẩm mới ($n = 0$) dùng hoàn toàn nội dung.
3. **Phổ biến:**
   $$P(i) = 0{,}7\,\frac{\text{pop}(i)}{\max \text{pop}} + 0{,}3\,\frac{\bar r_i}{5}$$
   - $\text{pop}(i)=\sum w\,e^{-\Delta t/14\text{ ngày}}$, với trọng số mua 1, giỏ 0,5, xem 0,1. Đơn đã hủy không tính.
   - $\bar r_i = (5m + \sum r)/(5 + n_i)$ là trung bình Bayes, $m$ là điểm trung bình toàn sàn.
4. **Theo phiên:**
   - Ngữ cảnh gồm sản phẩm đang xem, các sản phẩm vừa xem, rồi lịch sử người mua (mới nhất trước). Phần tử thứ $k$ có trọng số $0{,}8^k$; tối đa 20 phần tử.
   - $$\text{score}(j) = \lambda_u\,\frac{\sum_i w_i\,s(i,j)}{\sum_i w_i} + (1-\lambda_u)\,P(j),\quad \lambda_u = \frac{n_u}{n_u+0{,}5}$$
   - Không có ngữ cảnh thì dùng $P(j)$. Hai sản phẩm bằng điểm thì sản phẩm mới hơn đứng trước.

- **Dữ liệu và cache:** dữ liệu được nạp vào bộ nhớ, giữ 60 giây. Phù hợp quy mô hiện tại; khi catalog lớn cần tính trước bảng tương đồng.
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
  - `apps/api/src/modules/shop-catalog/recommendation.service.ts`, `recommendation-scoring.ts`;
  - migration `20261207000000_product_views`.
- Storefront:
  - `apps/storefront/lib/recommendations.ts`, `lib/recent-products.ts`;
  - `components/shop/product-view-tracker.tsx`.
- Kiểm thử:
  - `apps/api/test/recommendation-scoring.spec.ts`, `apps/api/test/shop-catalog.spec.ts`;
  - `apps/storefront/tests/unit/recent-products.test.tsx`, `proxy-access.test.ts`.
