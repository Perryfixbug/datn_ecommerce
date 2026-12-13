# Pipeline train trên SageMaker Processing Job

Pipeline mức 2 chạy một container CPU để đọc RDS PostgreSQL, tạo snapshot Parquet,
train/validation/test và ghi artifact vào S3. Code không tạo RDS, IAM, VPC, ECR,
scheduler hoặc endpoint inference. Chủ hạ tầng chuẩn bị các tài nguyên dưới đây.

## Thành phần và luồng chạy

```text
submit_processing_job.py → Processing Job (image ECR)
  → Secrets Manager → RDS private / SELECT read-only
  → snapshot Parquet trong cửa sổ N ngày
  → train / validation → refit train + validation → test
  → (đạt ngưỡng) refit toàn cửa sổ → batch ứng viên + điểm 0–1
  → S3 runs/<job-name>/... → manifest.json → latest.json
```

`production/config.py` kiểm tra config; `data.py` đọc RDS; `training.py` train và
đánh giá; `runner.py` quản lý snapshot/artifact; `retrain.py` điều phối job qua
SageMaker API. Mỗi lần chạy có một tên job và thư mục riêng. Không dùng CLI
nghiên cứu `scripts/pipeline.py` để chạy production.

## Đầu vào cần điền

Sao chép `ml/configs/production.example.yaml` và `ml/configs/sagemaker.example.yaml`
ra nơi quản lý cấu hình của bạn. File mẫu không chứa thông tin tài khoản thật.

| File              | Thông tin                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| production config | Secret ARN, Region, timezone dữ liệu gốc, CA bundle, cửa sổ, cohort, model/params, split và metric      |
| SageMaker config  | Region, bucket/prefix điều phối, scope, execution role, image digest, subnet/SG, CPU, volume và timeout |

`output_uri` là prefix nền của kết quả. Ví dụ `s3://my-bucket/recommendation`
sẽ tạo `recommendation/runs/<job-name>/`. Bucket điều phối giữ request/input/claim;
có thể dùng cùng bucket với kết quả nhưng phân quyền theo prefix.

Mặc định `mode: fixed` train đúng model và tham số đã chọn. `mode: search` chỉ
chạy các cấu hình liệt kê trong `search`, chọn theo validation rồi test cấu hình
thắng. Không dùng test để chọn model. Có adapter cho popularity, item_cf, ALS,
BPR, LightFM WARP/BPR và `weighted_hybrid`. Chỉ model được chọn mới import thư viện tương ứng.

## Model hybrid theo notebook

Config mẫu dùng `weighted_hybrid`, chốt từ `hybrid-run-config.json` của notebook
Amazon trên SageMaker:

```text
điểm = alpha × LightFM-WARP chuẩn hóa + (1 − alpha) × Popularity chuẩn hóa
```

- Cả hai điểm được chuẩn hóa min–max về `[0, 1]` trên toàn bộ candidate; vector
  hằng thành 0. Popularity là số người mua có positive với sản phẩm trong dữ liệu fit.
- `alpha` lấy theo bucket số positive của người mua trong dữ liệu fit:
  Very Low ≤ 2 < Low ≤ 5 < Medium ≤ 10 < High. Mặc định High 0,7, Medium 0,4,
  Low 0,1; bucket không khai báo (kể cả Very Low) dùng `unknown_alpha` = 0, tức chỉ
  dùng Popularity. Người mua chưa có trong ma trận cũng chỉ nhận Popularity.
- Tham số LightFM-WARP: `epochs` 40, `learning_rate` 0,01, `max_sampled` 20,
  `no_components` 64. `base` có thể đổi sang `als`, `bpr`, `item_cf`, `lightfm_bpr`.
- `min_user_history` 3 và `min_item_users` 5 theo `run-config.json` của notebook.

## Bước batch tạo ứng viên cho API

Khi `quality` là `eligible`, job fit lại cấu hình đã chọn trên toàn cửa sổ (kể cả
phần test) và ghi:

- `training/serving-model.joblib`: model dùng tạo ứng viên.
- `training/candidates.json.gz`: JSON nén gzip, `schema_version` 1.
  - `users`: `idNguoiMua` → tối đa `candidates_per_user` cặp `[idSanPham, điểm]`,
    đã loại sản phẩm người mua từng mua hoặc đánh giá.
  - `products`: `idSanPham` → tối đa `candidates_per_product` sản phẩm tương tự
    theo cosine của biểu diễn item (LightFM item embedding với model mặc định).
  - Mọi điểm thuộc `[0, 1]`: hybrid đã nằm trong khoảng này; điểm theo sản phẩm
    được chuẩn hóa min–max theo từng sản phẩm.

Runner nạp lại model và kiểm tra file ứng viên (schema, điểm, không gợi ý chính nó,
ID thuộc catalog) trước khi công bố. Sau `manifest.json`, nếu
`serving.publish_latest` bật, runner ghi `<output_uri>/latest.json` gồm `run_id`,
`window_end`, `candidates_key`, `size`, `sha256`. Run có `window_end` cũ hơn con
trỏ hiện tại không ghi đè. API chỉ cần đọc `latest.json` rồi tải `candidates_key`;
run `rejected` hoặc `insufficient_data` không đổi con trỏ.

## Quy tắc dữ liệu

- Cửa sổ là `[window_end - days, window_end)`, lọc bằng SQL bind parameters.
  `window_end` có timezone và được cố định trong request; không lấy ngày lớn nhất
  trong DB làm ngày production. Vượt `max_rows` thì dừng, không cắt mẫu âm thầm.
- Read-only transaction `REPEATABLE READ` giữ catalog/interaction nhất quán;
  đóng kết nối trước train. Bản export không phải tính năng snapshot của RDS.
- Purchase dùng thời điểm giao/nhận theo trạng thái đã cấu hình. Review dùng
  `thoiGianDanhGia`. Variant được quy về `SanPham.idSanPham`.
- Cohort `native` loại người/review Amazon import; `amazon` phục vụ nghiên cứu
  dữ liệu đã import; `all` dùng cả hai. Đơn mô phỏng do importer tạo không được
  tính thêm như purchase thật. Không ghép user Amazon với khách hàng native.
- Review từ 4 sao trở lên là positive mặc định; review thấp vẫn là history để
  loại sản phẩm đã biết. Ma trận model dùng tương tác nhị phân theo user–product,
  không nhân trọng số bởi số lượng hàng hoặc số sao.
- Split theo cutoff toàn cục, khác leave-last-out từng user của notebook.
  Candidate/min-item-support chỉ dùng dữ liệu fit. Target test không đi vào fit.
- Schema hiện chỉ lưu trạng thái catalog/đơn/review hiện tại; báo cáo offline
  không chứng minh tái hiện hoàn hảo trạng thái lịch sử tại cutoff.
- Với Amazon cũ, cửa sổ hiện tại có thể rỗng. Dùng cutoff lịch sử rõ ràng cho
  experiment; không tự sửa ngày event hoặc mở rộng về toàn bộ DB.

## Hạ tầng chủ dự án cần chuẩn bị

1. RDS PostgreSQL private, schema hiện tại đã được DBA triển khai. Cấp user
   SELECT-only trên các bảng cần đọc; không dùng user ghi của NestJS. Chọn
   primary hay replica theo tải thực tế; replica cần kiểm tra replication lag.
2. Secret dạng JSON có `host`, `port`, `dbname`, `username`, `password` (đối chiếu
   loader nếu secret dùng `database`). Không đưa secret value vào YAML/image.
3. Execution role đọc đúng secret/config prefix, ghi đúng output prefix, đọc ECR,
   ghi CloudWatch Logs và tạo ENI theo yêu cầu SageMaker. Nếu bucket/secret dùng
   CMK, bổ sung quyền KMS và key policy tương ứng.
4. Role gọi submit có quyền Create/Describe/StopProcessingJob, `iam:PassRole`
   đúng execution role và Get/Put/Delete trên prefix điều phối. Status kiểm
   checksum cần GetObject trên artifact output; worker không cần quyền xóa.
5. Subnet/SG cho Processing Job kết nối RDS port 5432. Inbound của RDS chỉ cho
   nguồn SG đó. Network isolation phải tắt để container gọi RDS/Secrets Manager.
6. Nếu không có NAT, cấu hình S3 gateway endpoint, Secrets Manager interface
   endpoint/private DNS và đường truy cập dịch vụ cần thiết cho ECR/Logs. Có S3
   endpoint chưa đồng nghĩa Secrets Manager truy cập được.
7. Dùng TLS `verify-full`, CA bundle RDS hiện hành được đặt ở đường dẫn config.
   Không đổi sang `sslmode=prefer` để vượt lỗi certificate.
8. DBA xem query plan trên staging và bổ sung index nếu cần. Giới hạn output
   bằng LIMIT không bảo đảm DB không scan/sort lớn. Timeout là cơ chế dừng, không
   thay thế index. Không chạy migration/seed từ job.

## Hợp đồng image để bên hạ tầng đóng gói

Image Linux x86_64/Python 3.11 cần có:

```text
/opt/program/ml/src/furniture_recommendation/
/opt/program/ml/sagemaker/processing_entrypoint.py
/opt/program/certs/global-bundle.pem
```

Đặt `PYTHONPATH=/opt/program/ml/src`; cài dependencies từ
`ml/sagemaker/requirements-processing.txt` khi build image, không cài trong job.
Chỉ copy source và entrypoint cần thiết, không copy `.venv`, raw datasets,
notebook output hoặc secret. Pin image bằng digest sau khi build/push ECR.

File requirements này pin dependencies trực tiếp theo môi trường notebook AWS,
không phải lock đầy đủ mọi dependency bắc cầu. Môi trường local có thể dùng NumPy
2; không dùng `uv sync` của môi trường nghiên cứu để dựng image production.
Nếu chọn LightFM, bên build cần compiler C và cài `lightfm==1.17` trong môi trường
NumPy 1.26 đã pin, sau đó kiểm thử image. Không tự bỏ model khi thiếu thư viện.
Image mặc định không cài LightFM để tránh buộc mọi job phải có compiler. Config
mẫu hiện dùng `weighted_hybrid` với nền `lightfm_warp`, nên image chạy config này
bắt buộc có LightFM; thiếu thư viện thì job dừng ở bước train, không tự đổi model.

Nếu đã chọn LightFM, sau khi image có compiler C và dependencies trong file trên,
bên build có thể cài thêm như sau (thực hiện khi build, không trong Processing Job):

```sh
python -m pip install setuptools==69.5.1 wheel==0.45.1
python -m pip install --no-build-isolation lightfm==1.17
```

### Chạy code mới mà không build lại image

Khi chưa build được image mới (máy không có Docker, user gửi job không có quyền ECR),
dùng `sagemaker/runtime/bundle.py` với image đang có trên ECR:

```sh
python ml/sagemaker/runtime/bundle.py build-wheel --infra ml/configs/sagemaker.yaml   # job không VPC, biên dịch wheel LightFM
python ml/sagemaker/runtime/bundle.py status --infra ml/configs/sagemaker.yaml --job-name <tên>
python ml/sagemaker/runtime/bundle.py upload-code --infra ml/configs/sagemaker.yaml   # in code_uri
```

Ghi `code_uri` vào sagemaker.yaml. Khi có `code_uri`, job train gắn thêm input
`/opt/ml/processing/input/code` và chạy `bootstrap.sh`: cài LightFM từ wheel (không cần
internet trong VPC) rồi chạy source đi kèm, ưu tiên hơn source cũ trong image. Mỗi lần
sửa code phải chạy lại `upload-code` (prefix theo hash nội dung) và dùng request-id mới.
Wheel build bằng `pip wheel` trên đúng image nên khớp Python 3.11 và NumPy 1.26.4.
Trong container SageMaker, `/tmp` không cho user `_apt` ghi; script build cho apt chạy bằng root.

Job được submit với entrypoint:

```text
python /opt/program/ml/sagemaker/processing_entrypoint.py
  --config /opt/ml/processing/input/config/production.json
  --run-id <job-name>
  --window-end <ISO-8601>
```

SageMaker tải config bất biến từ S3 vào input. Runner tự upload S3; không khai
báo `ProcessingOutput` trùng prefix. Volume local dùng để xử lý, không phải nơi
lưu bền vững. Sau job, dùng S3 và CloudWatch, không trông chờ ổ tạm còn nguyên.

## Chạy từ máy điều phối

Cần Python có `boto3==1.42.0`, PyYAML, `tzdata` (bắt buộc trên Windows) và source dự án; credentials dùng AWS profile
hoặc IAM role có sẵn. Script CLI tự thêm `ml/src` vào Python path. Ví dụ sau chạy
từ root repository, sau khi đã thay các giá trị mẫu và có image:

```sh
python ml/sagemaker/submit_processing_job.py dry-run --infra /path/sagemaker.yaml --config /path/production.yaml --request-id train-20261206-01 --window-end 2026-12-06T00:00:00Z
python ml/sagemaker/submit_processing_job.py start --infra /path/sagemaker.yaml --config /path/production.yaml --request-id train-20261206-01 --window-end 2026-12-06T00:00:00Z --wait
python ml/sagemaker/submit_processing_job.py status --infra /path/sagemaker.yaml --job-name <job-name>
python ml/sagemaker/submit_processing_job.py stop --infra /path/sagemaker.yaml --job-name <job-name>
```

`dry-run` chỉ kiểm tra config/in payload, không tạo job. `start` trả tên job
deterministic theo scope/request-id. Gửi lại request-id chỉ hợp lệ nếu config,
cutoff và infra giống nhau. Đổi model/params/cutoff dùng request-id mới.

Một scope chỉ có một job hoạt động. Lock S3 dùng conditional write, không xóa
theo TTL. Khi submit timeout, controller giữ claim vì AWS có thể đã nhận job.
Trước recovery, dừng controller cũ rồi dùng:

```sh
python ml/sagemaker/submit_processing_job.py recover --infra /path/sagemaker.yaml --job-name <job-name> --controller-stopped --wait
```

Recovery chỉ submit lại cùng tên và request bất biến; không chạy hai job với
hai tên khác nhau để chữa timeout. Không xóa claim thủ công khi chưa xác minh
job cũ đã terminal. Job thất bại cần một request mới để retrain thực sự.

Nếu AWS từ chối Create với lỗi validation/quyền và Describe xác nhận job chưa
tồn tại, service ghi failure marker rồi giải phóng claim có điều kiện. Sửa
config/quyền và dùng request-id mới; không hồi sinh request đã bị từ chối.

## Kết quả và tái lập

```text
runs/<job-name>/
  run-config.json
  snapshot/
    catalog.parquet
    interactions.parquet
    source-manifest.json
    snapshot-manifest.json
  training/
    model.joblib                # nếu đủ dữ liệu để fit (model đã đánh giá trên test)
    training-report.json
    serving-model.joblib        # chỉ khi eligible: fit lại trên toàn cửa sổ
    candidates.json.gz          # chỉ khi eligible: ứng viên + điểm 0–1 cho API
  manifest.json                 # công bố cuối cùng
latest.json                     # ở <output_uri>, trỏ tới candidates của run eligible mới nhất
```

`model.joblib` chứa model, mapping user/item và history cần để loại sản phẩm đã
biết. Runner nạp lại artifact trong process Python mới và kiểm tra recommendation
trước khi publish. Chỉ load artifact của chính hệ thống; joblib có thể thực thi mã khi load.

`training-report.json` chứa split, validation của từng config, selected config,
test metrics all/warm và quality. `eligible` chỉ nói đã vượt ngưỡng config,
không tự activate model hoặc deploy API. Ngưỡng mẫu bằng 0 không phải tiêu chuẩn
nghiệm thu kinh doanh; cần hiệu chỉnh bằng dữ liệu thật.

Job `Completed` chưa đủ: service status chỉ trả `SUCCEEDED` khi manifest hợp lệ
và artifact trên S3 khớp SHA-256/kích thước. `insufficient_data` là kết quả chất
lượng riêng: job vẫn hoàn tất báo cáo nhưng không có model đủ điều kiện sử dụng.
Không log ID user, password hoặc traceback SQL. Khi lỗi, xem step/error_type
trong log/status thay vì in exception thô.

Để phát lại snapshot đã tải từ run hoàn tất, dùng cùng source/window config và
cutoff, run-id mới, `PYTHONPATH=ml/src`. Ví dụ trên Linux:

```sh
PYTHONPATH=ml/src python ml/scripts/production_pipeline.py --config /path/production.yaml --run-id replay-01 --window-end 2026-12-06T00:00:00Z --snapshot-dir /path/snapshot --output-root ml/data/artifacts --local-only
```

Runner kiểm checksum và chữ ký source/window trước khi dùng snapshot; không đọc
RDS trong chế độ replay. Cùng snapshot/config bảo đảm split/ID mapping ổn định;
không cam kết model nhị phân giống từng byte giữa CPU/thư viện khác nhau.

## Kiểm chứng trước production

Ba file test tập trung vào dữ liệu, train/evaluation và retrain; không kết nối AWS
hoặc RDS thật. Từ `ml/`, dùng môi trường đã có dependencies:

```sh
python -m pytest tests/test_production_data.py tests/test_production_training.py tests/test_retrain.py -q
```

Sau unit test, chủ hạ tầng cần kiểm tra image import dependencies/CA, kết nối
staging RDS qua private network, snapshot nhỏ, manifest/checksum S3, stop/timeout
và tải RAM/volume thực. Cần benchmark trước khi chốt instance; kích thước trong
config mẫu chỉ phục vụ khởi đầu. Unit test không chứng minh SQL chạy đúng trên
schema RDS hay IAM/VPC đã cấu hình đúng.

## Kết quả kiểm chứng ngày 06/12/2026

- Hai lượt pytest; lượt cuối **131 passed**, chỉ ba file test nêu trên. Không
  chạy lượt thứ ba. Bao gồm fixture train/load lại popularity, item-CF, ALS/BPR,
  replay snapshot, publish manifest và các lỗi/concurrency của retrain service.
- SDK boto3 1.42.0/botocore 1.41.6 chấp nhận payload CreateProcessingJob và
  DeleteObject.IfMatch; CLI dry-run thành công, không gửi request AWS.
- Local Python 3.12/NumPy 2.5.5/Pandas 2.3.3 có cảnh báo deprecation Timedelta.
  Lượt đầu còn cảnh báo cache pytest; lượt cuối tắt cache provider, không bỏ test.
- Chưa build/chạy image Python 3.11 đã pin, chưa kiểm chứng LightFM, SQL trên RDS,
  IAM/VPC hoặc S3 thật. Cần smoke test staging trước khi dùng production.

## Tài liệu tham khảo AWS

- [Processing Job API](https://docs.aws.amazon.com/sagemaker/latest/APIReference/API_CreateProcessingJob.html)
- [Processing Job truy cập VPC](https://docs.aws.amazon.com/sagemaker/latest/dg/process-vpc.html)
- [RDS PostgreSQL SSL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html)
