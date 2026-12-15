# Pipeline train trên SageMaker Processing Job

Pipeline mức 2 chạy một container CPU để đọc RDS PostgreSQL, tạo snapshot Parquet,
train/test một model hybrid cố định và ghi artifact vào S3. Code không tạo RDS, IAM, VPC, ECR,
scheduler hoặc endpoint inference. Chủ hạ tầng chuẩn bị các tài nguyên dưới đây.

## Thành phần và luồng chạy

```text
submit_processing_job.py → Processing Job (image ECR)
  → Secrets Manager → RDS private / SELECT read-only
  → snapshot Parquet trong cửa sổ N ngày
  → gán nhãn theo cặp người mua–sản phẩm → cutoff toàn cục (Train/Test)
  → fit weighted_hybrid trên Train → đánh giá một Top-K/người mua trên Test
  → (đạt ngưỡng) gán nhãn lại + fit toàn cửa sổ → batch ứng viên + điểm 0–1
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
| production config | Secret ARN, Region, timezone dữ liệu gốc, CA bundle, cửa sổ, cohort, split, nhãn, tham số model, metric |
| SageMaker config  | Region, bucket/prefix điều phối, scope, execution role, image digest, subnet/SG, CPU, volume và timeout |

`output_uri` là prefix nền của kết quả. Ví dụ `s3://my-bucket/recommendation`
sẽ tạo `recommendation/runs/<job-name>/`. Bucket điều phối giữ request/input/claim;
có thể dùng cùng bucket với kết quả nhưng phân quyền theo prefix.

Pipeline chỉ train một model cố định, `weighted_hybrid` với nền `lightfm_warp`;
`mode` chỉ nhận `fixed`, không còn `mode: search`/danh sách `search` hay các adapter
popularity, item_cf, ALS, BPR, LightFM-BPR riêng. Tham số cố định như notebook,
không có vòng validation/tuning và không dùng Test để chọn cấu hình.

## Model weighted_hybrid (LightFM-WARP + Popularity)

Theo notebook `01-amazon-baseline-content-collaborative-aws-refactored-6.ipynb`
(cell 88, 98–104), nhưng nền là LightFM-WARP thay cho ALS:

```text
điểm = alpha × minmax(LightFM-WARP) + (1 − alpha) × minmax(Popularity)
```

- LightFM: `LightFM(no_components, learning_rate, max_sampled, loss="warp",
random_state=seed)`, rồi gọi `fit_partial(..., epochs=1, num_threads=1)` lặp
  `epochs` lần. Điểm của người mua trong ma trận là
  `item_embeddings @ user_embeddings[row] + item_biases + user_biases[row]`;
  người mua ngoài ma trận có điểm nền bằng 0.
- Popularity là số người mua có positive Train với từng sản phẩm candidate.
- Min–max về `[0, 1]` trên toàn bộ candidate (float32 như notebook); vector hằng thành 0.
- `alpha` theo bucket số positive Train của người mua trên mọi sản phẩm, trước khi
  lọc candidate: Very Low 1–2, Low 3–5, Medium 6–10, High > 10. Mặc định High 0,7,
  Medium 0,4, Low 0,1; bucket không khai báo (kể cả Very Low, No Train) dùng
  `unknown_alpha` = 0, tức chỉ dùng Popularity.
- Xếp hạng giảm dần theo điểm, hòa thì theo thứ tự candidate
  (`np.lexsort((index, -score))`, giống `hybrid_rank`), loại known items.
- Config: `model.name` bắt buộc `weighted_hybrid`, `params.base` chỉ nhận
  `lightfm_warp`, `base_params` chỉ gồm `epochs` 40, `learning_rate` 0,01,
  `max_sampled` 20, `no_components` 64 (thiếu khóa thì dùng mặc định này);
  `alpha_weights` là tập con của Very Low/Low/Medium/High trong `[0, 1]`.

## Nhãn, split và đánh giá theo notebook

Đơn vị sự kiện là cặp người mua–sản phẩm (cell 72–80). Timestamp nội bộ là micro giây UTC.

- **Split** (`split.train_ratio`, mặc định 0,8): first event của mỗi cặp được sắp
  theo `(first timestamp, product_id, user_id)`; cutoff toàn cục là timestamp tại
  vị trí `ceil(N × train_ratio)` (kẹp trong `[1, N − 1]`). Train là first timestamp
  `< cutoff`, Test là `>= cutoff`, nên các event cùng timestamp với cutoff luôn ở
  cùng phía Test. Report ghi cutoff, vị trí, tỷ lệ thực tế và số cặp/người mua/sản phẩm.
- **Gộp review lặp** (`labels.half_life_days`, mặc định 180): các review trước cutoff
  của cùng cặp gộp thành một rating với trọng số `2^((t − t_mới_nhất)/half_life)`;
  first event của cặp vẫn quyết định split.
- **Baseline có shrinkage** (`labels.shrinkage_lambda`, mặc định 4):
  `baseline = (tổng rating các cặp trước sự kiện + λ·μ) / (số cặp trước sự kiện + λ)`.
  "Trước sự kiện" là timestamp nhỏ hơn first review của cặp (Train) hoặc nhỏ hơn
  cutoff (Test); rating mỗi cặp là trung bình có trọng số tại thời điểm đó, μ là
  trung bình các cặp Train tại cùng thời điểm (giống timeline trong notebook).
  Positive khi `rating − baseline + μ > μ`; Train dùng rating gộp, Test dùng rating
  đầu tiên. Chưa có μ (review đầu tiên của dữ liệu) thì nhãn không xác định, không positive.
- **Purchase** là tín hiệu riêng của production (notebook chỉ có review): cặp có
  purchase luôn positive. Với cặp Train chỉ tính purchase trước cutoff; review của
  cặp Train xảy ra sau cutoff bị bỏ qua.
- **Candidate**: sản phẩm có ít nhất `evaluation.min_item_users` (mặc định 5) người
  mua positive Train. Ma trận nhị phân chỉ chứa positive Train thuộc candidate.
- **Known items**: mọi sản phẩm người mua đã tương tác trước cutoff (kể cả rating
  thấp, ngoài candidate); bị loại khỏi gợi ý.
- **Người mua được đánh giá**: có ít nhất `evaluation.min_user_history` (mặc định 3)
  positive Train thuộc candidate và ít nhất một positive Test thuộc candidate.
  Relevant là các positive Test thuộc candidate của người đó.
- **Metric**: một Top-K mỗi người mua với `evaluation.top_k` (mặc định 10):
  precision@K = hit/K, recall@K, hit_rate, NDCG (IDCG trên `min(K, |relevant|)`),
  MRR; trung bình user-macro. Lấy mẫu tối đa `evaluation.max_users` người mua bằng
  seed cố định. Report có `coverage` như notebook (`positive_test_users`,
  `eligible_users`, `candidate_coverage_eligible`, `candidate_coverage_overall`,
  `evaluation_users`, `evaluation_targets`, ...) và metric theo bucket lịch sử.
- **Quality**: `insufficient_data` khi không có người mua được đánh giá (hoặc split
  rỗng, thiếu candidate); `rejected` khi `candidate_coverage_eligible` nhỏ hơn
  `min_candidate_coverage` hoặc NDCG nhỏ hơn `min_ndcg`; còn lại `eligible`.

Khác biệt so với notebook: thêm purchase làm positive; split theo first event (review
hoặc purchase) của cặp; pipeline đọc cửa sổ `window.days` thay vì toàn bộ lịch sử;
không có phân tích độ nhạy lambda.

## Bước batch tạo ứng viên cho API

Khi `quality` là `eligible`, job gán nhãn lại với cutoff = `window_end` (mọi cặp
trong cửa sổ đều là dữ liệu fit), fit lại cùng tham số và ghi:

- `training/serving-model.joblib`: model dùng tạo ứng viên.
- `training/candidates.json.gz`: JSON nén gzip, `schema_version` 1.
  - `users`: `idNguoiMua` → tối đa `candidates_per_user` cặp `[idSanPham, điểm]`,
    đã loại sản phẩm người mua từng mua hoặc đánh giá.
  - `products`: `idSanPham` → tối đa `candidates_per_product` sản phẩm tương tự
    theo cosine của biểu diễn item (LightFM item embedding với model mặc định).
  - `popular`: tối đa `candidates_popular` (mặc định 100) cặp `[idSanPham, điểm]`
    xếp theo số người mua positive (min–max 0–1), hòa thì theo thứ tự candidate;
    API dùng cho khách chưa có ngữ cảnh. Trường tùy chọn: file của run cũ không có.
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
- Nhãn positive theo mục "Nhãn, split và đánh giá"; review không positive vẫn là
  history để loại sản phẩm đã biết. Ma trận model dùng tương tác nhị phân theo
  user–product, không nhân trọng số bởi số lượng hàng hoặc số sao.
- Split theo cutoff toàn cục như notebook. Candidate/min-item-support, μ và
  baseline chỉ dùng dữ liệu trước cutoff. Target test không đi vào fit.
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
Model duy nhất `weighted_hybrid` dùng nền `lightfm_warp`, nên image chạy pipeline
bắt buộc có `lightfm==1.17` (cần compiler C khi build, trong môi trường NumPy 1.26
đã pin); thiếu thư viện thì job dừng ở bước train, không tự đổi model.

Sau khi image có compiler C và dependencies trong file trên,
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

`training-report.json` chứa `split` (cutoff, tỷ lệ thực tế, số cặp), `labels`
(μ tại cutoff, số positive review/purchase), `candidates`, `metrics` (metric tại K,
`coverage`, `history_buckets`), `serving` và quality/reason. `eligible` chỉ nói đã vượt ngưỡng config,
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
python -m pytest tests/test_production_data.py tests/test_production_training.py tests/test_hybrid_serving.py tests/test_retrain.py -q
```

Test train end-to-end dùng LightFM thật và tự bỏ qua (`importorskip`) khi môi trường
không có `lightfm`; nên chạy trong image processing có đủ dependencies.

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
