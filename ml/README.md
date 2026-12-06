# Pipeline gợi ý sản phẩm nội thất

## Pipeline production RDS → SageMaker

Luồng production mức 2 có hướng dẫn riêng tại [SageMaker Processing Job](sagemaker/README.md).
Dùng `sagemaker/submit_processing_job.py` để start/status/stop/recover và
`scripts/production_pipeline.py` để chạy hoặc phát lại snapshot. Config mẫu nằm
ở `configs/production.example.yaml` và `configs/sagemaker.example.yaml`.
Luồng này độc lập với CLI nghiên cứu bên dưới, chưa tích hợp API recommendation.

Thư mục này là vùng nghiên cứu và huấn luyện độc lập với các ứng dụng trong
`apps/`. Mã huấn luyện không được import ngược vào NestJS. API chỉ tiêu thụ
artifact hoặc kết quả batch sau khi mô hình đã được đánh giá.

## Mục tiêu

Pipeline phục vụ bốn nguồn dữ liệu khác nhau:

- Amazon Home and Kitchen: review và metadata cho content-based và
  collaborative filtering.
- Amazon metadata: catalog sản phẩm và metadata dùng cho content-based, mapping ASIN và chatbot grounding.
- eCommerce behavior: chuỗi `view`, `cart`, `purchase` cho session model.
- Amazon Q&A: tài liệu hỏi đáp cho chatbot/RAG, không coi là rating.

Không gộp các nguồn bằng tên sản phẩm. Chỉ tạo mapping giữa các nguồn khi có
khóa ổn định như ASIN hoặc mapping được kiểm tra thủ công.

## Liên hệ với domain của dự án

| Dữ liệu nội bộ                    | Ý nghĩa trong model                                       |
| --------------------------------- | --------------------------------------------------------- |
| `SanPham.idSanPham`               | canonical product id cấp sản phẩm                         |
| `SanPham.maSanPham`               | public product code, không phải khóa ngoại dataset        |
| `BienThe.idBienThe`               | variant bán hàng; review/order quy về `SanPham`           |
| `DanhMuc.idDanhMuc`               | danh mục sàn                                              |
| `CuaHang.idCuaHang`               | seller/store                                              |
| `NguoiMua.idNguoiMua`             | buyer nội bộ; không map trực tiếp với user Amazon         |
| `ChiTietDonHang` + `DonHangRieng` | purchase signal                                           |
| `DanhGia`                         | rating/review signal, gắn theo variant rồi quy về product |

`idSanPham`, `idBienThe` và `idNguoiMua` là ID nội bộ. Không ghi đè chúng bằng
ASIN, `product_id` của REES46 hoặc `user_id` bên ngoài. Bảng mapping phải giữ
`source`, `source_id`, `canonical_product_id`, phương pháp và độ tin cậy.

## Cài đặt môi trường

Yêu cầu Python 3.11 trở lên. Khuyến nghị dùng `uv` hoặc virtualenv riêng cho
thư mục này. Bộ khung hiện không thêm dependency vào pnpm workspace.

```sh
cd ml
python -m venv .venv
.venv\Scripts\activate
python -m pip install -U pip
pip install -r requirements.txt
```

## Thứ tự chạy đề xuất

1. Đặt file dữ liệu thô vào `data/raw/` theo `configs/paths.yaml`.
2. Chạy kiểm tra schema và thống kê dữ liệu.
3. Lọc Home and Kitchen, chuẩn hóa product/review/behavior thành Parquet.
4. Tạo `product-mapping.csv`; chỉ giữ mapping tự động có confidence cao.
5. Chia interaction theo thời gian thành train/validation/test.
6. Train lần lượt popularity, content-based, collaborative, sequential và
   hybrid.
7. So sánh `Recall@K`, `NDCG@K`, `HitRate@K`, coverage và tỷ lệ sản phẩm còn
   hàng.
8. Chọn model và export artifact phiên bản hóa vào `data/artifacts/`.
9. Sau khi contract C-013 được chốt, tích hợp batch/provider vào API.

## Mapping không được phép làm ẩu

- Không nối Amazon với REES46 bằng `title` mà không có bước review mapping.
- Không dùng user Amazon làm người mua của hệ thống nội bộ.
- Không dùng Q&A như tín hiệu mua hoặc rating.
- Không dùng dữ liệu tương lai để tạo feature cho train.
- Không đưa dữ liệu cá nhân, token hoặc database dump chứa secret vào Git.

## Tải dữ liệu vào đúng thư mục

Các URL chính thức và dataset ID đã được gom vào `scripts/download-datasets.ps1`.
UCSD Home and Kitchen có file review 5-core rất lớn (khoảng 910 MB nén), vì
vậy hãy kiểm tra dung lượng ổ đĩa trước khi tải. Nguồn UCSD cung cấp review
Home and Kitchen và metadata theo category; các file Kaggle yêu cầu tài khoản
và Kaggle API token.

### 1. Cài Kaggle CLI (chỉ cần nếu tải hai bộ Kaggle)

```powershell
cd ml
uv pip install kaggle
```

Tạo API token tại Kaggle, tải `kaggle.json`, rồi đặt vào:

```text
C:\Users\<ten-user>\.kaggle\kaggle.json
```

Không commit file này.

### 2. Tải UCSD Home and Kitchen

```powershell
cd ml
.\.venv\Scripts\Activate.ps1
.\scripts\download-datasets.ps1
```

File sẽ vào:

```text
ml/data/raw/amazon-reviews/Home_and_Kitchen_5.json.gz
ml/data/raw/amazon-metadata/meta_Home_and_Kitchen.json.gz
```

### 3. Tải bộ hành vi từ Kaggle

```powershell
.\scripts\download-datasets.ps1 -IncludeBehavior
```

File sẽ vào:

```text
ml/data/raw/ecommerce-behavior/
ml/data/raw/furniture-products/
```

Có thể tải riêng từng bộ:

```powershell
.\scripts\download-datasets.ps1 -IncludeBehavior
.\scripts\download-datasets.ps1 -IncludeFurniture
```

### 4. Amazon Q&A

Không tải Q&A Kaggle bằng script mặc định vì Kaggle dataset này có thể thay đổi
file bên trong. Khi đã cấu hình Kaggle CLI, chạy:

```powershell
kaggle datasets download -d pypiahmad/amazon-question-and-answer-dataset `
  -p data/raw/amazon-qa --unzip
```

Q&A chỉ dùng cho chatbot/RAG. Nếu file có ASIN, giữ ASIN để nối với catalog;
nếu không có ASIN thì giữ `source_product_id` và không map cưỡng bức.

### 5. Kiểm tra sau khi tải

```powershell
Get-ChildItem data/raw -Recurse -File |
  Select-Object FullName, Length
```

Không đổi tên `product_id` của REES46 thành `SanPham.idSanPham`. Bước tiếp theo
là chạy ETL để tạo `data/processed/product-mapping.csv` và đo tỷ lệ mapping.

## Chạy pipeline sau khi có dữ liệu

Chạy lệnh từ thư mục `ml/` để `pyproject.toml` nhận `src/`:

```powershell
uv run --project . python -m scripts.pipeline prepare
uv run --project . python scripts/pipeline.py train
```

`prepare` đọc Amazon metadata/reviews, tạo catalog và interaction Parquet; nếu
có file behavior hoặc Q&A thì chuẩn hóa thêm vào `data/processed/`. `train` tạo
một run mới dưới `data/artifacts/runs/<timestamp>/` gồm content-based và
popularity artifact. Khi chưa có file behavior/Q&A, pipeline vẫn chạy được hai
model Amazon, nhưng metadata và reviews là bắt buộc.

Cấu trúc output:

```text
data/processed/
  catalog.parquet
  interactions.parquet
  behavior-interactions.parquet   # nếu có behavior
  qa-documents.parquet            # nếu có Q&A

data/artifacts/runs/<timestamp>/
  content-based/
    content-based.joblib
    catalog.parquet
    manifest.json
  popularity/
    popularity.parquet
    manifest.json
```

Đây là baseline offline. Chưa tích hợp API NestJS vì cần mapping artifact sang
`SanPham.idSanPham` và contract C-013.

## Các luồng train riêng

```powershell
uv run --project . python -m scripts.pipeline prepare
uv run --project . python -m scripts.pipeline train-amazon
uv run --project . python -m scripts.pipeline train-behavior
```

`train-amazon` dùng `catalog.parquet` và `interactions.parquet` để train
popularity, content-based và collaborative filtering. `train-behavior` chỉ dùng
`behavior-interactions.parquet` để train session sequential model. Không trộn
hai không gian product ID nếu chưa có mapping.

Notebook tương ứng:

```text
notebooks/01-amazon-baseline-content-collaborative.ipynb
notebooks/02-behavior-sequential.ipynb
notebooks/03-evaluation-hybrid.ipynb
```

Hybrid chỉ chạy sau khi các model nền đã được đánh giá; notebook thứ ba dùng để
chọn weights và kiểm tra kết quả hợp nhất.
