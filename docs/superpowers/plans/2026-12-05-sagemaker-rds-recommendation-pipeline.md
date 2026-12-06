# SageMaker RDS Recommendation Training Pipeline Implementation Plan

## Ghi nhận triển khai ngày 06/12/2026

Theo yêu cầu giảm số file và giới hạn tối đa 3 vòng kiểm thử, implementation gộp
Tasks 1–4 vào `ml/src/furniture_recommendation/production/config.py` và `data.py`;
Tasks 5–6 vào `training.py`; Task 7 vào `runner.py`; Tasks 8/12 vào `retrain.py`
và entrypoint/submitter trong `ml/sagemaker/`. Ba file test chính nằm ở `ml/tests/`.
Không thay CLI notebook cũ hoặc tạo package/framework mới. Cấu hình và cách vận
hành thực tế nằm tại [SageMaker README](../../../ml/sagemaker/README.md).

Các lựa chọn hiện thực: mặc định fixed model; cửa sổ half-open, không warm-up;
vượt max_rows thì dừng; temporal cutoff toàn cục; model artifact chứa mapping và
history; báo cáo tập trung trong training-report.json thay vì nhiều CSV rời.
Search chỉ quét danh sách model/params được khai báo. Không tự activate model,
thêm HTTP endpoint, tạo scheduler hoặc provision AWS. Image do chủ hạ tầng build
theo hợp đồng đường dẫn/dependencies trong README; smoke test AWS/RDS còn cần
tài nguyên thật được cấu hình.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng pipeline mức 2 chạy trên SageMaker Processing Job, đọc dữ liệu recommendation từ RDS PostgreSQL qua mạng private, chuẩn bị dữ liệu theo cửa sổ trượt N, train/validation/test, ghi kết quả và xuất artifact phiên bản hóa vào S3.

**Architecture:** Mã pipeline Python nằm độc lập trong `ml/`; SageMaker chỉ điều phối một Processing Job và cấp tham số runtime. Job dùng database user chỉ đọc để stream dữ liệu từ RDS, ghi snapshot Parquet vào thư mục tạm của job, chạy temporal split và train model cấu hình được, sau đó ghi run manifest, metrics và model artifact vào S3. NestJS chưa train model, chưa gọi model và chưa có endpoint recommendation trong phạm vi này.

**Tech Stack:** Python 3.11, psycopg 3, pandas, PyArrow/Parquet, scikit-learn, implicit, joblib, PyYAML, boto3, SageMaker Processing Job, Amazon S3, Amazon RDS PostgreSQL, AWS Secrets Manager, CloudWatch Logs.

**Spec:** Thiết kế đã được thống nhất trong cuộc hội thoại; phạm vi tham chiếu là `ml/notebooks/01-amazon-baseline-content-collaborative-aws.ipynb` và `ml/README.md`.

## Global Constraints

- TypeSpec không bị thay đổi; chưa triển khai C-053 API recommendation.
- `ml/` không được import ngược vào NestJS.
- RDS chỉ được truy cập bằng database user chỉ đọc; không chạy migration, seed, update hoặc delete từ Processing Job.
- Không ghi password, connection string đầy đủ, token hoặc dữ liệu cá nhân vào log, manifest hay Git.
- Artifact của mỗi run nằm trong thư mục bất biến `s3://<bucket>/recommendation/runs/<run-id>/`.
- Chỉ chọn model bằng validation; test chỉ chạy sau khi đã khóa cấu hình.
- Mặc định dùng interaction purchase và review hiện có trong schema. View/click/cart chỉ được thêm khi có bảng event production đã được xác nhận.
- Cửa sổ mặc định là 180 ngày và có `max_rows` bảo vệ tài nguyên; cả hai là tham số runtime.
- Không sửa Docker, Compose, CI/deploy hoặc provision AWS tự động trong repository; plan chỉ tạo code pipeline, cấu hình mẫu, tài liệu và kiểm thử.

---

### Task 1: Chốt data contract từ RDS

**Files:**

- Create: `ml/src/furniture_recommendation/data/rds_contract.py`
- Create: `ml/tests/data/test_rds_contract.py`
- Modify: `ml/README.md`

**Interfaces:**

- Produces `InteractionRow(user_id: str, product_id: str, event_type: str, value: float, occurred_at: datetime)`.
- Produces `CatalogRow(product_id: str, title: str | None, category: str | None, is_active: bool)`.
- Produces `RdsSnapshotSpec(window_end: datetime, window_start: datetime, max_rows: int | None)`.

- [ ] Ghi rõ mapping production: `NguoiMua.idNguoiMua` là `user_id`; `BienThe.idBienThe` nối qua `BienThe.idSanPham` thành `product_id`; purchase lấy từ `DonHang` + `DonHangRieng` + `ChiTietDonHang`; review lấy từ `DanhGia`.
- [ ] Chỉ coi đơn có `DonHangRieng.trangThaiDon IN ('DaGiao','DaNhan')` là purchase mặc định; đưa danh sách status vào config để thay đổi mà không sửa SQL.
- [ ] Dùng thời điểm xác nhận tín hiệu hợp lệ (`thoiGianGiao` hoặc `thoiGianNhan` theo status) cho thời điểm purchase và `DanhGia.thoiGianDanhGia` cho review; loại timestamp null hoặc nằm sau `window_end`.
- [ ] Giữ event key ổn định gồm khóa đơn/shop/variant hoặc khóa review; chỉ loại bản ghi trùng event. Gộp user–product sau khi chia tập, tránh cộng tín hiệu tương lai vào train.
- [ ] Tài liệu hóa rằng schema hiện tại chưa cung cấp view/click/cart event production; không giả lập chúng từ page request hoặc bảng khác.
- [ ] Viết test fixture cho đơn nhiều shop, nhiều variant cùng product, review trùng dòng và interaction ngoài cửa sổ.
- [ ] Chạy `uv run --project ml pytest ml/tests/data/test_rds_contract.py -v` và xác nhận các trường hợp biên.

### Task 2: Thêm cấu hình runtime cho RDS, cửa sổ và model

**Files:**

- Modify: `ml/configs/experiment.yaml`
- Modify: `ml/configs/paths.yaml`
- Modify: `ml/src/furniture_recommendation/config.py`
- Create: `ml/configs/production.example.yaml`
- Create: `ml/tests/test_config.py`

**Interfaces:**

- `load_production_config(path: Path | None = None) -> ProductionConfig`.
- `ProductionConfig` chứa `rds_secret_arn`, `s3_output_uri`, `window_days`, `max_rows`, `validation_ratio`, `test_ratio`, `models`, `primary_metric`, `min_candidate_coverage`.

- [ ] Bắt buộc đọc secret ARN, bucket/prefix, region và network identity từ biến môi trường hoặc SageMaker parameter; không lưu password trong YAML.
- [ ] Validate `window_days > 0`, `max_rows is None or max_rows > 0`, tổng train/validation/test bằng 1, model name thuộc registry và primary metric thuộc tập metric được hỗ trợ.
- [ ] Cho phép mỗi model có `enabled` và `params`; hỗ trợ tối thiểu `popularity`, `item_cf`, `als`, `bpr` theo lưới tham số của notebook AWS.
- [ ] Định nghĩa `window.mode: time`, `window.days: 180`, `window.max_rows: 5000000`, `window.warmup_days: 0` trong file mẫu.
- [ ] Không đưa giá trị thật của RDS, ARN thật hoặc tên bucket thật vào file mẫu.
- [ ] Viết test config hợp lệ, thiếu secret ARN, tỷ lệ split sai, model params sai kiểu và cửa sổ âm.

### Task 3: Xây RDS extractor stream và snapshot manifest

**Files:**

- Create: `ml/src/furniture_recommendation/data/rds_extract.py`
- Create: `ml/src/furniture_recommendation/data/rds_queries.py`
- Create: `ml/tests/data/test_rds_extract.py`

**Interfaces:**

- `load_rds_secret(secret_arn: str, region: str) -> RdsCredentials`.
- `extract_catalog(conn, spec: RdsSnapshotSpec, output_path: Path, batch_size: int) -> ExtractReport`.
- `extract_interactions(conn, spec: RdsSnapshotSpec, output_path: Path, batch_size: int) -> ExtractReport`.
- `write_snapshot_manifest(output_dir: Path, reports: list[ExtractReport], source_window: RdsSnapshotSpec) -> Path`.

- [ ] Dùng psycopg named cursor hoặc `COPY (SELECT ...) TO STDOUT` để đọc theo batch, không gọi `fetchall()`.
- [ ] SQL dùng tham số bind cho thời gian, max rows và status; không nối chuỗi trực tiếp từ runtime input.
- [ ] Truy vấn catalog chỉ lấy sản phẩm active/được phép bán theo cột trạng thái thực tế của `SanPham`, đồng thời giữ product id và variant mapping cần cho artifact.
- [ ] Truy vấn interaction phải có index-friendly predicate trên timestamp và join keys; không đọc toàn bộ bảng rồi lọc trong Python.
- [ ] Đặt transaction `READ ONLY`, isolation phù hợp cho snapshot nhất quán; đóng cursor/connection trong mọi đường lỗi.
- [ ] Ghi report gồm row count, min/max occurred_at, distinct users/items, rejected rows và query version; không ghi dữ liệu dòng hoặc PII.
- [ ] Test bằng fake cursor kiểm tra batch streaming, parameter binding, đóng connection và lỗi giữa chừng.

### Task 4: Implement cửa sổ trượt và chuẩn hóa processed dataset

**Files:**

- Create: `ml/src/furniture_recommendation/data/window.py`
- Modify: `ml/src/furniture_recommendation/data/prepare.py`
- Create: `ml/tests/data/test_window.py`
- Create: `ml/tests/data/test_prepare_production.py`

**Interfaces:**

- `resolve_window(window_end: datetime, days: int, warmup_days: int) -> RdsSnapshotSpec`.
- `apply_row_cap(interactions: pd.DataFrame, max_rows: int | None) -> pd.DataFrame`.
- `prepare_production_snapshot(catalog_path: Path, interactions_path: Path, output_dir: Path, config: ProductionConfig) -> PrepareReport`.

- [ ] Chọn `window_end` từ thời điểm job bắt đầu hoặc tham số cố định của run; ghi lại giá trị trong manifest để rerun tái lập.
- [ ] Lấy interaction trong `[window_start, window_end)` bằng SQL có bind parameters, thứ tự thời gian và event key ổn định. Mặc định vượt max_rows thì dừng với RESOURCE_LIMIT; không âm thầm cắt mẫu làm sai phân bố. Hàm apply_row_cap chỉ dùng fixture/kiểm tra, không thay thế giới hạn truy vấn.
- [ ] Mặc định không đọc warm-up ngoài cửa sổ. Nếu bật sau này, phải khai báo giới hạn đọc riêng và tính điều kiện từ history trước từng cutoff; không dùng toàn cửa sổ để chọn user/item cho train.
- [ ] Loại item không có trong catalog, user không hợp lệ, event value không hữu hạn và interaction trùng theo khóa chuẩn hóa.
- [ ] Xuất `catalog.parquet`, `interactions.parquet`, `prepare-report.json` và checksum SHA-256 cho từng file.
- [ ] Test không lấy dữ liệu ngoài cửa sổ, cap đúng N dòng, không làm thay đổi thứ tự deterministic và không rò rỉ target tương lai.

### Task 5: Tách temporal split và evaluation khỏi notebook

**Files:**

- Create: `ml/src/furniture_recommendation/evaluation/temporal_split.py`
- Modify: `ml/src/furniture_recommendation/evaluation/recommender.py`
- Modify: `ml/src/furniture_recommendation/evaluation/metrics.py`
- Create: `ml/tests/evaluation/test_temporal_split.py`
- Create: `ml/tests/evaluation/test_metrics.py`

**Interfaces:**

- `build_temporal_split(interactions: pd.DataFrame, config: SplitConfig) -> SplitResult`.
- `evaluate_rankers(rankers, context, split_name, top_k_values) -> EvaluationReport`.
- `EvaluationReport.to_json() -> dict[str, object]`.

- [ ] Production dùng các cutoff thời gian toàn cục trong cửa sổ (train → validation → test), lấy nhiều target mỗi user trong mỗi khoảng. Giữ per-user leave-last-out của notebook như chế độ so sánh offline riêng, không tuyên bố nó chống leakage toàn cục. Candidate và min_item_users chỉ tính từ tập fit; user đủ điều kiện chỉ xét history trước cutoff.
- [ ] Chỉ dùng history trước target timestamp để sinh recommendation; không dùng interaction tương lai.
- [ ] Tính `hit_rate`, `recall`, `precision`, `ndcg`, `mrr`, candidate coverage, warm-user rate và cold-start rate.
- [ ] Tách metric warm-only và all-user; primary metric mặc định `ndcg_at_10`.
- [ ] Không chọn tham số bằng test; test chỉ nhận cấu hình đã chọn từ validation.
- [ ] Test với user có một target, nhiều target, item mới ở test, user mới ở test và danh sách recommendation ngắn hơn K.

### Task 6: Chuẩn hóa model registry nội bộ và artifact export

**Files:**

- Create: `ml/src/furniture_recommendation/models/registry.py`
- Create: `ml/src/furniture_recommendation/artifacts.py`
- Modify: `ml/src/furniture_recommendation/training/collaborative.py`
- Modify: `ml/src/furniture_recommendation/training/popularity.py`
- Create: `ml/tests/models/test_registry.py`
- Create: `ml/tests/test_artifacts.py`

**Interfaces:**

- `register_model(name: str, trainer: TrainerFn) -> None`.
- `train_model(name: str, interactions: pd.DataFrame, catalog: pd.DataFrame, params: dict, output_dir: Path) -> ModelArtifact`.
- `write_run_manifest(run_dir: Path, manifest: RunManifest) -> Path`.
- `validate_artifact(run_dir: Path) -> ArtifactValidation`.

- [ ] Đăng ký model bằng tên cấu hình, không dùng `if` rải rác trong CLI.
- [ ] Giữ model item-CF hiện có và thêm adapter ALS/BPR theo interface chung nếu notebook production cần chúng.
- [ ] Mỗi model export artifact, catalog/product ids, params, package versions, input checksum và model-specific manifest.
- [ ] Ghi trạng thái chất lượng candidate, eligible, rejected hoặc insufficient_data. Eligible không phải model đang phục vụ; giai đoạn này không tự activate model.
- [ ] Kiểm tra artifact có thể load lại trong một process Python mới và recommendation không trả duplicate/context product.

### Task 7: Xây orchestration CLI cho Processing Job

**Files:**

- Modify: `ml/scripts/pipeline.py`
- Create: `ml/scripts/production_pipeline.py`
- Create: `ml/tests/test_production_pipeline.py`
- Modify: `ml/README.md`

**Interfaces:**

- `run_production_pipeline(config: ProductionConfig, run_id: str, output_root: Path) -> PipelineResult`.
- CLI commands: `prepare-rds`, `train-production`, `evaluate-production`, `run-production`.

- [ ] `run-production` mặc định mode=fixed: load secret → connect RDS → extract → prepare → split → train bằng model/params đã chọn → validation diagnostics → refit train+validation → test → artifact validation → upload. mode=search là tùy chọn offline để tìm config bằng validation, không bắt buộc trong retrain production.
- [ ] Mỗi bước ghi status JSON atomically để job bị dừng có thể xác định bước lỗi; không tự coi run lỗi là thành công.
- [ ] Run ID gồm UTC timestamp và random suffix; không ghi đè run trước.
- [ ] Nhận runtime args `--config`, `--run-id`, `--window-end`, `--model`, `--param-json`, `--output-uri` để retry và thử nghiệm có kiểm soát.
- [ ] Khi một model lỗi, run phải ghi lỗi rõ ràng; chỉ cho phép tiếp tục các model khác nếu config `fail_fast: false`.
- [ ] Chạy unit test với fake RDS/S3 và fixture nhỏ; không kết nối RDS production trong test.

### Task 8: Đóng gói SageMaker Processing Job

**Files:**

- Create: `ml/sagemaker/processing_entrypoint.py`
- Create: `ml/sagemaker/submit_processing_job.py`
- Create: `ml/sagemaker/README.md`
- Create: `ml/sagemaker/requirements-processing.txt`
- Create: `ml/tests/sagemaker/test_processing_entrypoint.py`

**Interfaces:**

- `submit_processing_job(arguments: ProcessingJobArguments) -> str` trả về SageMaker processing job name.
- Entrypoint đọc `/opt/ml/processing/input/config/production.yaml`, ghi output vào `/opt/ml/processing/output` và exit code khác 0 khi pipeline thất bại.

- [ ] Dùng SageMaker Processing Job CPU, image Python 3.11 có dependencies đã lock; không cài package trong lúc job chạy.
- [ ] Mount input config read-only, output vào `/opt/ml/processing/output`, source code vào `/opt/ml/processing/code`.
- [ ] Truyền DB secret ARN, S3 output URI và runtime parameters bằng environment/arguments; secret value chỉ được resolve trong process.
- [ ] Cấu hình `NetworkConfig` để job chạy trong private subnets có route tới RDS và S3; ưu tiên S3 VPC endpoint để không mở database ra Internet.
- [ ] Ghi CloudWatch log các mốc bước, row counts và metric; không ghi SQL password, DSN hoặc user-level identifiers.
- [ ] Submitter hỗ trợ `--dry-run` in JSON payload đã che secret và `--wait` theo dõi trạng thái.
- [ ] Không đặt schedule trong submitter; lịch retrain là task orchestration tiếp theo, còn Processing Job phải chạy được thủ công trước.

### Task 9: Chuẩn bị yêu cầu RDS/IAM/network cho production

**Files:**

- Create: `ml/sagemaker/production-checklist.md`
- Modify: `ml/notebooks/amazon-sagemaker-guide.md`

- [ ] Tạo database user chỉ đọc cho schema/table cần extract; không dùng user của NestJS runtime.
- [ ] Tạo Secrets Manager secret chứa host, port, database, username và password; Processing execution role chỉ có `secretsmanager:GetSecretValue` trên đúng ARN.
- [ ] Đặt SageMaker job trong cùng VPC/Region với RDS; security group của RDS chỉ cho inbound TCP 5432 từ security group của SageMaker job.
- [ ] Cấu hình route tới S3 bằng S3 VPC endpoint hoặc NAT theo quyết định hạ tầng; không mở RDS public chỉ để job kết nối.
- [ ] Cấp S3 quyền tối thiểu: đọc config/raw cần thiết và ghi `recommendation/runs/*`; không cấp bucket-wide delete.
- [ ] Kiểm tra RDS connection limit, statement timeout và read replica nếu training query ảnh hưởng workload production.
- [ ] Kiểm tra index cho timestamp/join columns trước khi chạy dữ liệu thật; không tự tạo migration trong task này.
- [ ] Chạy smoke test kết nối từ Processing image bằng `SELECT 1` và một query giới hạn trước khi chạy full window.

### Task 10: Kiểm thử end-to-end trên dữ liệu fixture và run kiểm chứng

**Files:**

- Create: `ml/tests/integration/test_production_pipeline_fixture.py`
- Create: `ml/tests/fixtures/production/` fixture Parquet/JSON nhỏ
- Modify: `ml/README.md`

- [ ] Fixture mô phỏng ít nhất hai user, hai product, một product không còn active, một đơn nhiều shop, review, target mới và interaction ngoài cửa sổ.
- [ ] Chạy đầy đủ prepare → train → validation → test → export → reload artifact không cần AWS hoặc RDS thật.
- [ ] Kiểm tra output bắt buộc: source manifest, snapshot manifest, prepare report, validation CSV, best config, final test, run config, model manifest và artifact.
- [ ] Chạy `uv run --project ml pytest ml/tests -q`.
- [ ] Chạy pipeline một lần với `window_end` cố định và xác nhận cùng snapshot/config tạo cùng split và ID mapping; metric nằm trong tolerance đã công bố cho backend tính toán. Không yêu cầu file model nhị phân giống từng byte giữa các máy.
- [ ] Chạy smoke test trên RDS staging hoặc read replica đã được chủ dự án xác nhận; không chạy trên database production nếu chưa có cửa sổ bảo trì/read replica.
- [ ] Ghi rõ passed, failed và not run trong README; không tuyên bố production-ready nếu chưa có network smoke test.

### Task 11: Cập nhật lịch sử prompt và bàn giao

**Files:**

- Modify: `docs/prompts/prompt-history.md`

- [ ] Thêm đúng một dòng ID tiếp theo, mô tả plan đã tạo, không ghi secret hoặc thông tin hạ tầng nhạy cảm.
- [ ] Không cập nhật TypeSpec, Prisma migration hoặc NestJS module ở giai đoạn này.
- [ ] Bàn giao các đầu vào còn cần chủ dự án chốt: tên Region/bucket, private subnet/security group, có dùng RDS read replica không, status đơn hợp lệ, và thời lượng cửa sổ N mặc định.

## Tiêu chí nghiệm thu

### Task 12: Service retrain và trạng thái job

**Files:** tạo `ml/src/furniture_recommendation/retrain.py`, `ml/tests/test_retrain.py`; dùng lại `ml/sagemaker/submit_processing_job.py`.

- [ ] Public interface nội bộ: `start_retrain(request_id, config_uri, window_end) -> job_name`, `get_retrain_status(job_name) -> status`, `stop_retrain(job_name) -> None`. Chưa mở HTTP endpoint; CLI và tích hợp NestJS tương lai gọi cùng service.
- [ ] Dùng request_id ổn định để tạo job name deterministic. Gửi lại cùng request trả job đã có; request_id trùng nhưng config/window khác phải từ chối. Dùng S3 conditional create để claim request và lưu config hash trước submit; xử lý timeout bằng DescribeProcessingJob trước retry.
- [ ] Chỉ cho một run hoạt động trong một scope môi trường/model: claim S3 bằng If-None-Match, giải phóng bằng ETag có điều kiện. Nếu process chết, recovery kiểm tra trạng thái SageMaker trước khi thu hồi claim, không xóa khóa chỉ vì hết thời gian.
- [ ] Mapping trạng thái: REQUESTED → RUNNING → SUCCEEDED/FAILED/STOPPED. Chất lượng eligible/rejected là trường riêng. SUCCEEDED yêu cầu SageMaker Completed và manifest cuối cùng cùng checksum artifact đều có trên S3.
- [ ] Retry lỗi mạng tạm thời có giới hạn; không retry lỗi cấu hình hoặc dữ liệu rỗng. Snapshot extract dở phải bỏ và đọc lại toàn snapshot, không nối batch từ hai transaction. Retry train dùng snapshot đã hoàn tất, không tự truy vấn RDS lần nữa.
- [ ] Test duplicate request, submit timeout nhưng AWS đã nhận, khóa cạnh tranh, stop, upload dở và metric không đạt. Không tạo tài nguyên AWS trong unit test.
- [ ] Scheduling không bắt buộc để nghiệm thu service: chủ hạ tầng có thể gắn scheduler gọi cùng entrypoint sau khi chạy tay ổn định. Không thêm Lambda/Step Functions/Model Registry ở mức 2.

### Các chi tiết bắt buộc khi thực hiện Tasks 1–10

- **Snapshot:** một transaction REPEATABLE READ READ ONLY cho catalog và interaction; đóng ngay sau extract, trước train/upload. Giới hạn thời gian extract và statement timeout để tránh transaction giữ snapshot quá lâu trên primary. Snapshot ở đây là Parquet export, không phải RDS DB snapshot.
- **TLS:** psycopg dùng sslmode=verify-full và RDS CA bundle; đóng gói CA vào image. Chuẩn hóa timestamp không múi giờ theo timezone nguồn đã xác nhận, không mặc định chúng là UTC. Nếu không biết timezone nguồn thì dừng extract.
- **Dữ liệu Amazon import:** schema có amazonReviewerId/amazonReviewKey; đơn sinh để import review không được đồng thời tính thành purchase thật. Task 1 phải kiểm tra importer và lọc cohort; không trộn user Amazon với khách thật. Cửa sổ dữ liệu cũ rỗng phải báo insufficient_data, không tự kéo ngày về quá khứ hoặc lấy toàn DB.
- **Catalog:** chỉ lấy cột cần thiết, join với product trong snapshot để giới hạn export. Metadata/status hiện tại không phải lịch sử tại cutoff; ghi hạn chế này vào báo cáo offline. Không đánh giá bằng giá trị feature tương lai khi có lịch sử tương ứng.
- **Metric:** sửa NDCG trong metrics.py trước khi dùng: discount theo vị trí thực trong recommendation, không nén danh sách hits. Fixture relevant={B}, recommendations=[A,B], K=2 phải cho NDCG=1/log2(3), không phải 1. Candidate coverage thấp, không có warm user hoặc test rỗng phải báo insufficient_data thay vì metric thành công bằng 0/NaN.
- **Model:** chuyển logic notebook thành adapter; không mặc định model item-item đang có tương đương user-personalized ranker notebook. LightFM WARP/BPR được hỗ trợ khi chọn model đó; text/hybrid đang comment không tự bật. Chỉ import thư viện của model được chọn. Kiểm chứng và lock bộ NumPy/LightFM vì notebook dùng NumPy 1.26 nhưng pyproject hiện yêu cầu NumPy 2.
- **Resource:** sparse matrix vẫn có thể hết RAM; giới hạn users/items/nnz, tránh ma trận item×item dense, kiểm tra volume trước extract. max_rows chỉ giới hạn đầu ra chưa bảo đảm DB không scan; cần EXPLAIN trên staging để chọn index, DBA thực hiện migration khi được duyệt.
- **Mạng:** NetworkConfig phải tắt network isolation để container gọi RDS/Secrets Manager. Private subnet cần S3 gateway endpoint và Secrets Manager interface endpoint với private DNS, hoặc NAT được chủ hạ tầng chọn. Xác minh quyền tạo ENI, subnet IP, DNS, egress và đường truy cập ECR/Logs cần cho job; S3 endpoint một mình chưa đủ.
- **IAM:** tách submitter (Create/Describe/StopProcessingJob và iam:PassRole đúng execution role) với execution role (S3 prefix, secret ARN, logging, image/ENI cần thiết). Nếu dùng CMK, thêm quyền KMS tương ứng. Bắt đầu single-instance CPU, ghi image digest/timeout/volume/threads vào manifest; kích thước máy chốt bằng smoke test.
- **S3 publish:** chọn một cơ chế upload cho mỗi prefix, không để boto3 và ProcessingOutput cùng ghi đè. Upload snapshot và artifacts theo run prefix, kiểm checksum, ghi manifest hoàn tất cuối cùng; thư mục tạm không chứng minh output đã bền vững. Lỗi/killed job lấy trạng thái từ SageMaker và CloudWatch, không trông chờ finally luôn chạy.
- **Trạng thái dữ liệu:** schema không có đầy đủ lịch sử status/refund/review edits, nên export là trạng thái quan sát tại extraction. Ghi hạn chế này thay vì khẳng định backtest point-in-time hoàn hảo. Không tự tạo event history ngoài phạm vi.

### Thứ tự thực hiện và bàn giao hạ tầng

Thực hiện Tasks 1–7 và test fixture trước; song song chủ dự án chuẩn bị Task 9. Sau khi image/role/subnet có sẵn, thực hiện Task 8, Task 12, Task 10 rồi Task 11. Docker/image build, ECR push, IAM/VPC/RDS/S3 và scheduler do chủ hạ tầng thực hiện; đây là dependency để chạy AWS, không phải phần đã provision.

### Tài liệu AWS đã đối chiếu

- [Processing Job truy cập VPC](https://docs.aws.amazon.com/sagemaker/latest/dg/process-vpc.html).
- [Network isolation và VPC](https://docs.aws.amazon.com/sagemaker/latest/dg/interface-vpc-endpoint.html).
- [RDS PostgreSQL SSL verify-full](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html).

### Checklist nghiệm thu tổng hợp

- Một Processing Job có thể đọc RDS bằng read-only credentials, tạo snapshot trong cửa sổ cấu hình và kết thúc mà không sửa dữ liệu RDS.
- Có thể thay `window_days`, `max_rows`, model và hyperparameters mà không sửa source code.
- Validation search ghi lại toàn bộ cấu hình đã thử; test được chạy sau khi khóa cấu hình.
- Mỗi run có manifest, checksum, metrics, model params, package versions và artifact loadable.
- Job lỗi có exit code khác 0 và log chỉ chứa thông tin vận hành cần thiết.
- Artifact được ghi vào S3 theo run ID, không ghi đè run cũ.
- Chưa có endpoint recommendation, request-time inference, cold-start fallback hoặc realtime interaction update; các phần này thuộc plan tiếp theo.

## Quyết định cần xác nhận trước khi triển khai

1. Dùng RDS primary, read replica hay snapshot/export trung gian cho training query. Khuyến nghị read replica nếu dữ liệu đủ lớn.
2. Purchase hợp lệ là `DaGiao`, `DaNhan`, hay cả hai.
3. Mặc định cửa sổ thời gian là 180 ngày hay giá trị khác.
4. Có cần thêm bảng event view/click/cart trước khi train model hay chỉ bắt đầu bằng purchase/review.
5. SageMaker Processing Job chạy trong private subnet nào và dùng S3 VPC endpoint hay NAT.
