# Chạy notebook Amazon bằng SageMaker Processing Job

Thư mục này chạy notebook
[01-amazon-baseline-content-collaborative-aws.ipynb](../../notebooks/01-amazon-baseline-content-collaborative-aws.ipynb)
dưới dạng Processing Job, không cần mở Studio JupyterLab. Job đọc file raw Amazon trên S3,
train và đánh giá các mô hình như notebook, rồi upload kết quả lên S3. Job không kết nối
RDS và không ghi vào database của web.

Cách chạy thủ công trên JupyterLab vẫn theo
[amazon-sagemaker-guide.md](../../notebooks/amazon-sagemaker-guide.md). Luồng retrain từ RDS
là [submit_processing_job.py](../submit_processing_job.py) (xem [README](../README.md)), không phải thư mục này.

## Thành phần

| File              | Vai trò                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `launch.py`       | Upload notebook và runner lên S3, tạo Processing Job tên `retrain-offline-<thời gian>-<mã>`, in tên job         |
| `setup.sh`        | Entrypoint trong container: cài gcc, LightFM 1.17 và matplotlib rồi chạy `run_notebook.py`                      |
| `run_notebook.py` | Chạy lần lượt code cell của notebook, đổi đường dẫn sang `/opt/ml/processing/*`, bỏ cell cài gói và EDA/biểu đồ |
| `watch.py`        | In trạng thái job và log CloudWatch mỗi phút tới khi job kết thúc                                               |

Image dùng chung với luồng retrain (`ml/Dockerfile`, cần bản có `libgomp1`). Notebook tự tải
dữ liệu từ `RAW_PREFIX` trong cell cấu hình (`s3://dataset-recommeder/amazon-recommender/raw/`).

## Cách chạy

Chạy trong thư mục `ml/`, dùng credentials AWS có quyền tạo job `retrain-*`, `iam:PassRole`
execution role và ghi bucket điều phối. Config là file SageMaker không commit
(`configs/sagemaker.yaml`, xem `configs/sagemaker.example.yaml`); script chỉ đọc `region`,
`bucket`, `role_arn`, `image_uri`, `instance_type`.

```sh
python sagemaker/offline/launch.py --config configs/sagemaker.yaml --grid 10 --skip-search
python sagemaker/offline/watch.py --config configs/sagemaker.yaml retrain-offline-...
```

| Tham số         | Ý nghĩa                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `--mode`        | `original` (mặc định): đúng logic notebook. `furniture`: thử nghiệm chỉ giữ sản phẩm nội thất, nới điều kiện thời gian, lưới lịch sử 1/2/3 |
| `--grid`        | Mức lọc dùng cho cả `MIN_USER_HISTORY_GRID` và `MIN_ITEM_USERS_GRID`, ví dụ `10`; bỏ trống thì dùng lưới 5/10 của notebook                 |
| `--skip-search` | Bỏ bước dò tham số trên validation (cell 88), dùng cấu hình tốt nhất ghi trong `BEST_ROWS`                                                 |
| `--max-hours`   | Thời gian tối đa của job, mặc định 12 giờ                                                                                                  |

Dừng job: `aws sagemaker stop-processing-job --processing-job-name <tên>` hoặc
`stop_processing_job` của boto3. CLI `submit_processing_job.py stop` không nhận tên
`retrain-offline-*`.

## Thay đổi so với notebook khi bật `--skip-search`

- Cell 88 được thay bằng bảng cấu hình tốt nhất trên validation của job
  `retrain-offline-20261206-2110-6e098b` (HISTORY=10, MIN_ITEM_USERS=10), giữ nguyên số liệu
  validation. Bảng được ghi vào `best-validation-configs.csv` kèm cột `source_job`.
- Cell 90 chấm test xong model nào thì giải phóng model đó, chỉ giữ `item_cf` và `als` (bỏ
  bảng train đi kèm) để xuất gợi ý. Notebook gốc giữ mọi model nên hết RAM 8 GB của
  `ml.t3.large` ở model thứ tư.
- Thêm hai chỉ số:
  - `map`: MAP@10, tính theo từng user rồi lấy trung bình, chuẩn hóa bởi min(số target, 10).
  - `catalog_coverage`: số sản phẩm khác nhau xuất hiện trong top-10 của các user được chấm
    (mặc định 2.000), chia cho số candidate. Với 2.000 user × 10 gợi ý, giá trị tối đa bị
    chặn bởi 20.000 / số candidate.

  Các chỉ số khác (HitRate, Recall, Precision, NDCG, MRR) tính đúng như notebook.

Muốn chọn lại cấu hình (ví dụ khi đổi lưới hoặc dữ liệu) thì chạy không có `--skip-search`,
rồi cập nhật `BEST_ROWS` và `BEST_SOURCE` theo `best-validation-configs.csv` của job đó.

## Kết quả

`s3://<bucket>/recommendation/offline/<tên job>/artifacts/`, upload liên tục trong lúc chạy
nên job lỗi giữa chừng vẫn còn các file đã ghi:

- `best-validation-configs.csv`, `validation-search-results.csv`, `final-test-results.csv`.
- `final-models/<model>/`: model, danh sách item/user, catalog của `item_cf` và `als`.
- `similar-items/<model>.csv` và `<model>-furniture.csv`: top-10 ASIN tương tự cho mỗi ASIN
  (`asin, rank, similar_asin, score`). Bản `-furniture` chỉ gồm sản phẩm nội thất. `item_cf`
  dùng cosine trên vector người dùng; `als` dùng cosine trên vector nhân tố sản phẩm.
- `run-config.json`: seed, lưới, tham số và phiên bản thư viện.

## Giới hạn đã gặp

- Tài khoản hiện chỉ có quota Processing cho `ml.t3.large` (2 vCPU, 8 GB, CPU burstable).
  Chuẩn bị dữ liệu mất khoảng 25 phút. Dò tham số một mức lọc 10/10 mất khoảng 2 giờ.
  Lưới đủ 5/10 × 5/10 nhiều khả năng hết RAM; cần xin quota máy lớn hơn trong Service Quotas.
- IAM user gửi job không được `ListProcessingJobs`; xem danh sách job trên console
  SageMaker → Processing jobs hoặc dùng `watch.py` với tên job.
- Không tái sử dụng SQLite giữa các job: mỗi job tự tải và dựng lại dữ liệu từ raw.
