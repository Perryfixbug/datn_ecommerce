# Luồng gợi ý sản phẩm (C-013)

Tài liệu mô tả các bước xử lý của hệ gợi ý trên web, theo thứ tự dữ liệu đi qua hệ thống: chuẩn bị dữ liệu, thu thập tín hiệu, nạp dữ liệu, chấm điểm, trả kết quả và hiển thị. Hợp đồng API và công thức chi tiết nằm ở [C-013](../api/shop/C013-get-recommendations.md).

## Tổng quan

```text
Dữ liệu Amazon ──import──▶ PostgreSQL ◀──ghi── Storefront (mua, giỏ, lượt xem)
                              │
                              ▼ danh sách sản phẩm (cache 5 phút) + lịch sử người mua
                  RecommendationService (NestJS) ◀── ứng viên model trên S3 (SageMaker)
                              │ điểm model + thưởng danh mục
                              ▼
     GET /api/v1/products/recommendations ──▶ trang chủ, sản phẩm, giỏ hàng
```

Việc tính điểm chạy trong API NestJS. Pipeline SageMaker (`ml/`, model `weighted_hybrid`) tính trước ứng viên kèm điểm 0–1 và lưu trên S3; API nạp định kỳ (biến `RECOMMENDATION_S3_URI`), xếp theo điểm model cộng thưởng cùng danh mục con, thiếu thì lấp bằng sản phẩm cùng danh mục, danh sách phổ biến và sản phẩm mới. Request không gọi SageMaker; thiếu cấu hình hoặc S3 lỗi thì chỉ gợi ý theo danh mục và sản phẩm mới. Công thức xem [C-013](../api/shop/C013-get-recommendations.md).

## Bước 1. Chuẩn bị dữ liệu

### 1.1. Cấu trúc database

Hệ gợi ý đọc các bảng có sẵn và thêm một bảng mới:

| Bảng                              | Dùng làm                                                         |
| --------------------------------- | ---------------------------------------------------------------- |
| `SanPham`, `BienThe`, `DanhMuc`   | Đặc trưng nội dung: tên, danh mục, thẻ, thông số, phân loại, giá |
| `ChiTietDonHang` + `DonHangRieng` | Tín hiệu mua (bỏ đơn `DaHuy`)                                    |
| `ChiTietGioHang`                  | Tín hiệu thêm giỏ (giỏ hiện tại)                                 |
| `DanhGia`                         | Điểm đánh giá để tính trung bình Bayes                           |
| `LuotXemSanPham` (mới)            | Lượt xem của người mua đăng nhập: `soLan`, `xemLanCuoi`          |

Bảng `LuotXemSanPham` được tạo bởi migration `apps/api/prisma/migrations/20261207000000_product_views`. Trên server, `deploy.sh main` chạy migration trước khi khởi động API.

### 1.2. Nạp dữ liệu mẫu từ Amazon

Site demo chưa có đủ đơn hàng thật, nên dùng bộ dữ liệu Amazon (metadata sản phẩm và review nhóm nội thất) làm dữ liệu khởi đầu. Script `pnpm --filter api import:amazon` (`apps/api/scripts/import-amazon.ts`):

1. Đọc file JSON Lines (local hoặc S3) theo stream.
2. Chỉ giữ sản phẩm thuộc nhánh `Furniture`, có tên, giá và ít nhất một review.
3. Chuẩn hóa giá trị: bỏ HTML, giữ brand, lọc URL ảnh https, đổi USD sang VND rồi làm tròn tới 1.000đ.
4. Gán danh mục sàn hai cấp "phòng > loại sản phẩm" (vd. "Phòng khách > Bàn trà") theo `scripts/amazon-category-by-asin.json` (đã phân loại theo tên từng sản phẩm). ASIN chưa có trong file thì dùng `scripts/amazon-category-map.json` theo danh mục Amazon. Tên tiếng Việt rút gọn lấy từ `scripts/amazon-title-vi.json`, tên gốc lưu ở `details.originalTitle`. Danh mục cũ của importer không còn sản phẩm sẽ bị xóa.
5. Chia sản phẩm vào các cửa hàng seed `SEED001`, `SEED002`, … (mặc định 100 sản phẩm mỗi cửa hàng).
6. Tạo người mua mô phỏng từ `reviewerID`, tạo đơn hàng mô phỏng rồi mới tạo đánh giá, để giữ đúng ràng buộc "đã mua mới được đánh giá". Mỗi sản phẩm nhận tối đa `AMAZON_MAX_REVIEWS_PER_PRODUCT` đánh giá (mặc định 50, tính cả lần chạy trước) để đánh giá trải đều, không dồn vào vài sản phẩm đầu file.

Script dùng ID ổn định nên chạy lại không tạo trùng. Biến môi trường và lưu ý bảo mật xem [README của API](../../apps/api/README.md#import-dữ-liệu-amazon). Dữ liệu mẫu chỉ dùng cho môi trường demo (local, anha.company).

Sau bước này, mỗi đơn mô phỏng là một tín hiệu "mua" và mỗi review là một điểm đánh giá. Nhờ vậy, ngay từ đầu hệ gợi ý đã có dữ liệu đồng tương tác và độ phổ biến.

## Bước 2. Thu thập tín hiệu khi người dùng duyệt web

| Hành vi                    | Nơi xử lý                                  | Kết quả                                                       |
| -------------------------- | ------------------------------------------ | ------------------------------------------------------------- |
| Mở trang chi tiết sản phẩm | `components/shop/product-view-tracker.tsx` | Đưa ID lên đầu cookie `anha-shop.recent` (tối đa 20, 30 ngày) |
|                            | `POST /api/v1/products/{id}/views`         | Người mua đăng nhập: cộng `soLan` trong `LuotXemSanPham`      |
| Thêm vào giỏ, đặt hàng     | Luồng giỏ hàng và checkout có sẵn          | Dòng `ChiTietGioHang`, `ChiTietDonHang`                       |
| Đánh giá sau khi nhận hàng | Luồng đánh giá có sẵn                      | Dòng `DanhGia`                                                |

Khách chưa đăng nhập chỉ có cookie; `POST views` trả 204 nhưng không ghi database. Cookie chỉ chứa ID sản phẩm công khai.

## Bước 3. Nạp dữ liệu

`RecommendationService` (`apps/api/src/modules/shop-catalog/recommendation.service.ts`) chỉ giữ trong bộ nhớ danh sách sản phẩm công khai gồm danh mục, ngày đăng và tình trạng còn hàng. Danh sách làm mới ở nền mỗi 5 phút; request trong lúc làm mới dùng bản cũ.

Ứng viên của model do `RecommendationCandidatesService` đọc từ S3 (`latest.json` mỗi 10 phút, chỉ tải file mới khi run đổi).

## Bước 4. Ứng viên của model

File `candidates.json.gz` do pipeline `ml/` ghi sau mỗi lần train đạt chất lượng `eligible`, điểm 0–1:

1. `users`: tối đa 50 sản phẩm cho mỗi người mua, điểm $\alpha\cdot\text{LightFM} + (1-\alpha)\cdot\text{Phổ biến}$ theo độ dài lịch sử.
2. `products`: tối đa 50 sản phẩm tương tự cho mỗi sản phẩm, theo cosine embedding LightFM.
3. `popular`: tối đa 100 sản phẩm theo số người mua quan tâm.

Model chỉ biết sản phẩm có ít nhất 5 người mua quan tâm, nên API vẫn cần thứ tự lấp chỗ ở bước 6.

## Bước 5. Nhận request và dựng ngữ cảnh

Controller `PublicProductsController.recommendations()`:

1. Kiểm tra `productId`, `recentProductIds` (tối đa 20 ID số) và `limit` (1–30). Sai định dạng trả 400.
2. Nếu có token hợp lệ của người mua, lấy `buyerId`. Token sai trả 401; storefront tự gọi lại như khách.
3. Dựng ngữ cảnh theo thứ tự ưu tiên:
   1. sản phẩm đang xem (`productId`);
   2. `recentProductIds`, gồm sản phẩm trong giỏ (ở trang giỏ) rồi tới sản phẩm vừa xem;
   3. lịch sử của người mua (đã mua trừ đơn hủy, đang trong giỏ, đã xem), mới nhất trước. API chỉ đọc lịch sử của người mua đang gọi, tối đa 20 dòng mỗi nguồn.

   Phần tử thứ $k$ có trọng số $0{,}8^k$; giữ tối đa 20 phần tử. Sản phẩm không còn công khai bị bỏ qua.

4. Tập loại trừ gồm mọi sản phẩm trong ngữ cảnh, để không gợi ý lại món đang xem, đã xem hay đã có trong giỏ.

## Bước 6. Chấm điểm và xếp hạng

`rankRecommendations()` (`recommendation-scoring.ts`):

1. Điểm model: theo ngữ cảnh $M(j) = \sum_k w_k\,\text{Model}_{i_k}(j) / \sum_k w_k$; theo người mua là điểm trong danh sách của người đó.
2. Điểm cuối $= M(j) + b\cdot$ tỷ trọng ngữ cảnh cùng danh mục con với $j$, $b = 0{,}1$ (giá trị tạm).
3. Lấp chỗ: danh sách theo ngữ cảnh → danh sách người mua → sản phẩm cùng danh mục con → danh sách phổ biến → sản phẩm mới nhất. Bỏ sản phẩm trùng, hết hàng, thuộc ngữ cảnh.
4. Một ô mỗi 4 gợi ý (tối đa 2) ở cuối dành cho sản phẩm đăng trong 30 ngày chưa có trong model.

Công thức đầy đủ ở [C-013](../api/shop/C013-get-recommendations.md#quy-tắc-nghiệp-vụ).

## Bước 7. Trả kết quả và hiển thị

1. API đổi danh sách ID thành `ProductCard` (`ShopCatalogService.cards`) và giữ nguyên thứ tự xếp hạng.
2. Storefront gọi API ở ba nơi, đều hiển thị mục "Có thể bạn sẽ thích":

| Nơi               | Cách gọi                                             | Ngữ cảnh gửi lên                     |
| ----------------- | ---------------------------------------------------- | ------------------------------------ |
| Trang chủ         | Server Component, `lib/recommendations.ts`           | Cookie vừa xem + token người mua     |
| Chi tiết sản phẩm | Server Component, `lib/recommendations.ts`           | `productId` + cookie vừa xem + token |
| Giỏ hàng          | Client, qua proxy `/api/v1/products/recommendations` | Sản phẩm trong giỏ + cookie vừa xem  |

3. Ở giỏ hàng, proxy gắn token người mua; nếu API trả 401 vì token hết hạn thì proxy gọi lại như khách. Nhờ vậy client không bị chuyển về trang đăng nhập chỉ vì phần gợi ý.
4. Mục "Sản phẩm bạn đã xem" (hồ sơ, giỏ hàng, chi tiết sản phẩm) không qua thuật toán. Nó đọc tối đa 8 ID từ cookie rồi lấy chi tiết từng sản phẩm; sản phẩm đã ẩn trả 404 và bị bỏ qua.

## Bước 8. Đánh giá offline (tách khỏi web)

Thư mục `ml/` huấn luyện và so sánh các mô hình trên cùng bộ dữ liệu Amazon bằng SageMaker Processing Job (`ml/sagemaker/offline/`). Job đọc dữ liệu raw trên S3 và ghi kết quả lên S3, không kết nối database của web. Kết quả dùng để chọn và biện luận trọng số cho công thức trên web. Các bước trong notebook `ml/notebooks/01-amazon-baseline-content-collaborative-aws.ipynb`:

1. **Làm sạch metadata:** bỏ HTML, giải mã ký tự, gộp khoảng trắng; ASIN viết hoa, đúng 10 ký tự chữ/số; chuẩn hóa category thành danh sách đường dẫn; ASIN trùng thì giữ bản ghi đủ trường nhất; thiếu ASIN hoặc tiêu đề thì loại.
2. **Làm sạch review:** loại bản ghi thiếu user/ASIN, số sao ngoài 1–5, timestamp không hợp lệ hoặc ở tương lai; bỏ trùng theo (user, sản phẩm, thời gian, số sao). Chỉ review ≥ 4 sao là tín hiệu thích. Chỉ giữ sản phẩm có review, ghép theo ASIN.
3. **Chia tập theo thời gian cho từng user:** gộp mỗi cặp user–sản phẩm về lần thích đầu tiên; 2 tương tác cuối là test, 2 tương tác liền trước là validation, phần còn lại là train. User cần ít nhất `MIN_USER_HISTORY` (5 hoặc 10) + 4 tương tác để được đánh giá.
4. **Chống rò rỉ:** ứng viên chỉ lấy từ thống kê train (`MIN_ITEM_USERS` 5 hoặc 10); chọn cấu hình bằng NDCG@10 trên validation, train lại trên train + validation rồi đánh giá test một lần.
5. **Mô hình so sánh:** Popularity, Item-CF, ALS, BPR, LightFM WARP và LightFM BPR; chỉ số Precision, Recall, HitRate, MRR, NDCG ở K = 10.

Pipeline retrain từ dữ liệu website (`ml/src/furniture_recommendation/production/`) chia theo mốc thời gian chung trong cửa sổ 180 ngày: 15% thời gian cuối là test, 15% liền trước là validation.

## Bước 9. Triển khai và kiểm tra

1. Merge vào `main`, chạy `deploy.sh main` trên EC2. Script sao lưu database, build image, chạy migration rồi khởi động lại container.
2. Kiểm tra sau deploy:
   - `GET https://anha.company/api/v1/products/recommendations?limit=4` trả danh sách sản phẩm;
   - mở vài trang sản phẩm, rồi xem trang chủ và giỏ hàng có mục "Sản phẩm bạn đã xem";
   - người mua đăng nhập xem sản phẩm thì có dòng mới trong `LuotXemSanPham`.

## Giới hạn hiện tại

- Gợi ý chỉ cập nhật theo hành vi mới sau mỗi lần train lại; model chỉ phủ sản phẩm có ít nhất 5 người mua quan tâm.
- Hệ số thưởng danh mục $b$ chưa được chọn bằng thử nghiệm offline.
- Tín hiệu giỏ chỉ lấy từ giỏ hiện tại; món đã xóa khỏi giỏ không còn được tính.
- Lượt xem của khách và lịch sử "đã xem" chỉ nằm trong cookie của từng trình duyệt.
- Chưa ghi lượt click vào gợi ý, nên chưa đo được CTR trên web.
