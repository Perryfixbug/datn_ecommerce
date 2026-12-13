# API skeleton

`DatabaseModule` cung cấp `PrismaService` qua DI. Module nghiệp vụ cần import `DatabaseModule` để inject provider này. Runtime đọc `.env` tại thư mục làm việc hoặc `apps/api/.env`; biến môi trường có sẵn được ưu tiên. URL phải dùng `postgres:` hoặc `postgresql:`, có host và tên database. Không log URL/mật khẩu.

Ứng dụng kết nối khi khởi tạo, dừng khởi động nếu không kết nối được và ngắt kết nối khi đóng ứng dụng. `main.ts` đã bật shutdown hooks. Health vẫn chỉ là liveness, không kiểm tra database mỗi request. Các lệnh dev/build/typecheck/test tự sinh Prisma Client trước khi chạy. Runtime production cần được cấp `DATABASE_URL`; không chạy migration tự động khi khởi động.

Seed demo chỉ chạy thủ công trên PostgreSQL local `127.0.0.1:55432/furniture_ecommerce`, user `app_user`, schema `public`. Script từ chối URL khác và không chạy khi khởi động API hoặc migrate. Chạy từ root:

```sh
pnpm --filter api prisma:seed
```

Seed tạo `NguoiDung` vai trò `NhanVien` ở trạng thái `BiKhoa`, bản ghi `NhanVienSan` và ba danh mục gốc Bàn, Ghế, Tủ. Mật khẩu là chuỗi ngẫu nhiên không công bố và tài khoản không đăng nhập được; auth chưa tích hợp. ID demo cố định; chạy lại không tạo trùng hay đổi dữ liệu đã có. Không tạo ví, giao dịch hoặc dữ liệu bán hàng. Không chạy lệnh này trên database production.

NestJS modular monolith. Run from the repository root:

- pnpm --filter api dev
- pnpm --filter api build
- pnpm --filter api test

Health: GET http://localhost:4000/api/v1/health. This is liveness only, not database readiness.

Prisma đã có schema PostgreSQL theo `docs/specs/database/DB_Schema.md`, migration khởi tạo đã áp dụng trên PostgreSQL local và tích hợp runtime NestJS. Có seed demo chỉ dùng local; chưa có auth handlers.

Add business modules incrementally under src/modules. Keep provider integrations under src/infrastructure when implemented; do not create empty modules ahead of time. Runtime validation is provided by the Zod pipe; there is no class-validator DTO source of truth.

## Prisma: bước 1

- `prisma/schema.prisma`: 27 model, giữ tên bảng/cột theo đặc tả.
- `prisma.config.ts`: đọc `apps/api/.env` nếu có; biến môi trường đã tồn tại được ưu tiên. Không cần `DATABASE_URL` cho validate/generate. Cấu hình này chỉ dùng cho CLI, không cấu hình kết nối runtime của NestJS.
- `.env.example`: URL minh họa, không phải thông tin đăng nhập thật. Không commit `.env`.
- Client ESM được sinh vào `generated/prisma`, không commit; sinh lại sau khi sửa schema.

Chạy từ root, không truy cập database:

```sh
pnpm --filter api exec prisma format
pnpm --filter api prisma:validate
pnpm --filter api prisma:generate
```

### Ánh xạ PostgreSQL

- `BIGINT(16)` → `bigint`, không tự tăng; `16` là độ rộng hiển thị của mô hình nguồn, không phải độ dài lưu trữ. Ứng dụng phải cấp ID trước khi tạo dữ liệu.
- `DATETIME` → `timestamp(0)` không múi giờ; `DATE` → `date`. Cần thống nhất quy ước múi giờ trước khi tích hợp nghiệp vụ. Không dùng `@updatedAt` vì mô hình chỉ khai báo default thời điểm tạo.
- Các kiểu liệt kê giữ `varchar(30)` và giá trị mặc định, không đổi sang PostgreSQL enum. `lyDoHuy` giữ `varchar` không giới hạn do nguồn không khai báo độ dài. Metadata `utf8mb4` không áp dụng cho PostgreSQL.
- Tên unique index có tiền tố `uq_<bảng>_` để không trùng giữa các bảng trong PostgreSQL; giữ nguyên tập cột, thứ tự và khả năng nhận NULL. Unique trên cột và unique index cùng một cột được biểu diễn một lần.
- Giữ các hành vi FK được khai báo (`Restrict`/`Cascade`). Hành vi không khai báo dùng `NoAction` cho cả xóa và cập nhật. Quan hệ ghép giữ nguyên thứ tự cột nguồn/đích trong đặc tả.
- 49 CHECK được lưu bằng ghi chú `// CHECK` ở từng model và SQL trong migration khởi tạo. Chỉ được thực thi sau khi áp dụng migration; không dùng `db push` thay migration.

Bước 1 xác minh schema và sinh client. Bước 3, 4 đã kiểm tra kết nối, áp dụng migration và đối chiếu ràng buộc trên PostgreSQL local. Better Auth chưa tích hợp.

## PostgreSQL local bằng Docker

Service `postgres` dùng PostgreSQL 18, chỉ mở `127.0.0.1:55432` và lưu dữ liệu trong volume `postgres-data` tại `/var/lib/postgresql`. Compose yêu cầu `apps/api/.env` có `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`; Prisma dùng `DATABASE_URL` cùng thông tin đăng nhập. Không commit hoặc in nội dung `.env`.

Chạy riêng database từ root:

```sh
docker compose up -d --no-deps --wait postgres
docker compose ps postgres
docker compose stop postgres
```

`DATABASE_URL` trong `.env` dùng `127.0.0.1:55432` khi chạy trên host. Khi chạy API trong Docker, URL phải dùng hostname `postgres:5432`, không dùng localhost.

Đổi `POSTGRES_PASSWORD` trong file không tự đổi mật khẩu của database đã khởi tạo trên volume. Không dùng `docker compose down -v` để sửa thông tin đăng nhập vì sẽ xóa dữ liệu. Các giá trị `POSTGRES_*` là cấu hình khởi tạo local; phân quyền ứng dụng production cần thiết kế riêng. Khởi động service chỉ tạo database trống, không tạo 27 bảng, không migrate hoặc seed.

## Migration: bước 2

`prisma/migrations/20261122000000_init/migration.sql` gồm 27 bảng, 271 cột, 42 FK, 22 unique, 39 index thường và 49 CHECK. `migration_lock.toml` khóa provider PostgreSQL; Prisma Config chỉ rõ thư mục migrations.

SQL nền được sinh offline bằng lệnh sau, sau đó bổ sung CHECK từ đặc tả (không chạy lại với output trỏ vào migration đã bổ sung vì sẽ ghi đè CHECK):

```sh
pnpm --filter api exec prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script
```

Migration đã được áp dụng trên PostgreSQL local bằng `prisma migrate deploy` và đối chiếu 27 bảng, 271 cột, 42 FK, 49 CHECK cùng các index. Không dùng `migrate reset`, `db push` hoặc áp dụng migration này lên database có sẵn bảng khi chưa đánh giá baseline. `test/database-migration.spec.ts` kiểm tra cấu trúc migration so với đặc tả.

# Import dữ liệu Amazon

Importer đọc JSON Lines theo stream và ghi vào PostgreSQL qua Prisma. Cần chạy migration và generate client trước khi import.

````powershell
$env:AMAZON_METADATA_PATH = "../../ml/data/raw/amazon-metadata/metadata.json.gz"
$env:AMAZON_REVIEWS_PATH = "../../ml/data/raw/amazon-reviews/reviews.json.gz"
$env:AMAZON_USD_TO_VND = "25000"
pnpm --filter api prisma:generate
pnpm --filter api import:amazon
Trong development, importer mặc định chỉ đọc 100 metadata và 100 review. Có thể đổi bằng `AMAZON_DEV_METADATA_LIMIT` và `AMAZON_DEV_REVIEW_LIMIT`. Production mặc định không giới hạn; không đặt `AMAZON_ALLOW_PRODUCTION_LIMIT=true` nếu muốn import toàn bộ dữ liệu.

```powershell
$env:NODE_ENV = "development"
$env:AMAZON_DEV_METADATA_LIMIT = "100"
$env:AMAZON_DEV_REVIEW_LIMIT = "100"
pnpm --filter api import:amazon
````

Khi import production đầy đủ, dùng `NODE_ENV=production` và để trống `AMAZON_METADATA_LIMIT`, `AMAZON_REVIEW_LIMIT`.

`reviewerName` hoặc `review_name` được dùng làm tên hiển thị, `reviewerID` làm khóa user, `asin` làm khóa sản phẩm. Giá USD được đổi sang VND theo tỷ giá cố định của biến môi trường. `DanhMuc` là category sàn; `DanhMucShop` được tạo riêng theo brand/shop. Import tạo đơn hàng mô phỏng trước khi tạo đánh giá để giữ đúng quan hệ nghiệp vụ.

Giá trị được chuẩn hóa trước khi ghi (`scripts/amazon-import-values.ts`): bỏ thẻ HTML và giải mã entity ở tên, mô tả, review; giữ hoa/thường của brand (bỏ dạng "Visit the X Store"); ảnh lấy danh sách URL https không trùng vào `details.imageUrls`, ảnh đầu vào `anh`; giá lấy mức thấp nhất của khoảng giá rồi làm tròn tới 1.000đ. Sản phẩm thiếu tên hoặc giá bị bỏ qua. Chỉ sản phẩm có cấp `Furniture` trong cây danh mục Amazon được import; đồ bếp, trang trí, gia dụng bị loại và review của chúng cũng bị bỏ qua. Giới hạn metadata tính theo số sản phẩm nội thất đã lưu, không theo số dòng đọc. Danh mục con được ánh xạ sang danh mục sàn qua `scripts/amazon-category-map.json`. Sản phẩm import có `moderationStatus = DaDuyet`; đơn mô phỏng ghi đúng giá và tên sản phẩm. Không đặt `AMAZON_IMPORT_PASSWORD` thì tài khoản người bán/người mua mô phỏng không đăng nhập được.

### Cửa hàng seed và chế độ chỉ sản phẩm

Sản phẩm không gắn theo brand mà được chia cho các cửa hàng seed tự sinh (`SEED001`, `SEED002`, …), mỗi cửa hàng tối đa `AMAZON_SEED_STORE_SIZE` sản phẩm (mặc định 100); số cửa hàng = làm tròn lên (số sản phẩm / kích thước). Sản phẩm được sắp theo brand rồi ASIN trước khi chia nên cùng brand nằm ở cửa hàng kề nhau và kết quả không đổi giữa các lần chạy cùng dữ liệu. Tên shop, chủ shop, địa chỉ (theo danh mục hành chính của hệ thống) là ngẫu nhiên nhưng cố định theo số thứ tự; mô tả ghi rõ "Sản phẩm mẫu nhập từ dữ liệu Amazon". Người bán seed có email `seed-shop-NNN@anha.test`, hồ sơ đã xác minh, cửa hàng `HoatDong`/`DaXacMinh`.

| Biến                         | Mặc định | Ý nghĩa                                                                                     |
| ---------------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `AMAZON_SEED_STORE_SIZE`     | `100`    | Số sản phẩm tối đa mỗi cửa hàng seed                                                        |
| `AMAZON_SEED_STORE_PASSWORD` | trống    | Mật khẩu chung của người bán seed; trống thì không đăng nhập được, chạy lại sẽ đổi mật khẩu |
| `AMAZON_IMPORT_REVIEWS`      | `true`   | `false`: chỉ import sản phẩm, không tạo người mua, đơn mô phỏng hay đánh giá                |
| `AMAZON_REQUIRE_REVIEWED`    | `true`   | Chỉ nhận sản phẩm có ít nhất một review trong file review (khớp tập dữ liệu train)          |

Chỉ đặt `AMAZON_SEED_STORE_PASSWORD` qua biến môi trường của phiên chạy; không ghi vào mã, file commit hoặc log. Sản phẩm mẫu vẫn mua được như sản phẩm thường, nên chỉ import vào môi trường demo (local, anha.company); site có khách thật cần cơ chế chặn mua trước.

### Import theo allowlist từ job lấy mẫu

Job lấy mẫu (`ml/scripts/sample_amazon_core.py`) sinh `asins.json`, `reviewers.json` và `titles-en.json`. Tên tiếng Việt thêm vào `scripts/amazon-title-vi.json` như cũ.

| Biến                             | Mặc định | Ý nghĩa                                                                                                                                                                     |
| -------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AMAZON_ASIN_ALLOWLIST_PATH`     | trống    | Mảng JSON ASIN (10 chữ/số, tự viết hoa). Chọn sản phẩm theo danh sách thay cho bộ lọc nhánh `Furniture`; vẫn bỏ sản phẩm thiếu tên/giá; log số ASIN tìm thấy, import, thiếu |
| `AMAZON_REVIEWER_ALLOWLIST_PATH` | trống    | Mảng JSON reviewerID. Chỉ import review của người trong danh sách trên sản phẩm của lần import này và bỏ `AMAZON_MAX_REVIEWS_PER_PRODUCT` để lịch sử mỗi người đầy đủ       |

File sai định dạng (không phải mảng, rỗng, phần tử không phải chuỗi, ASIN sai mẫu) thì dừng trước khi ghi. Giới hạn development (`AMAZON_DEV_*`, `AMAZON_METADATA_LIMIT`, `AMAZON_REVIEW_LIMIT`) vẫn áp dụng; import đầy đủ cần `NODE_ENV=production`. Sản phẩm ngoài nhánh `Furniture` (trang trí, chăn ga, lưu trữ) lấy danh mục từ `scripts/amazon-category-map.json` theo cấp cụ thể nhất (bỏ qua cấp gốc `Home & Kitchen`); không khớp thì vào `Khác > <cấp cuối của Amazon>`.

Sản phẩm đã có trong database (theo `amazonAsin`) giữ nguyên cửa hàng; chỉ sản phẩm mới được chia vào chỗ trống của cửa hàng seed hiện có (theo `AMAZON_SEED_STORE_SIZE`) rồi mới mở cửa hàng seed tiếp theo.

### Xóa dữ liệu demo Amazon trước khi import lại

`pnpm --filter api reset:amazon` (`scripts/reset-amazon.ts`) xóa sản phẩm có `amazonAsin` (biến thể, liên kết danh mục shop, lượt xem, tri thức chatbot), người mua mô phỏng (`amazonReviewerId`) cùng đơn, đánh giá, địa chỉ, ví của họ, cửa hàng `SEEDnnn` không còn dữ liệu thật và danh mục sàn rỗng của importer. Giữ `AmazonImportRun` và tài khoản người bán seed. Xóa theo lô 1.000 id, mỗi lô một transaction. Sau khi xóa và import lại, chạy `index:chatbot`.

| Biến                             | Mặc định | Ý nghĩa                                                                                                                       |
| -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `AMAZON_RESET_CONFIRM`           | trống    | Trống: chỉ in số dòng sẽ xóa theo bảng. `delete-amazon-data`: xóa thật. Giá trị khác: báo lỗi                                 |
| `AMAZON_RESET_ALLOW_NATIVE_REFS` | `false`  | `true`: xóa cả giỏ hàng, lượt xem, báo cáo, liên kết video/live của dữ liệu thật trỏ tới dữ liệu Amazon (in rõ số dòng trước) |

Script từ chối (thoát mã 1) khi người dùng thật có giỏ hàng, lượt xem, báo cáo trên sản phẩm Amazon mà chưa đặt `AMAZON_RESET_ALLOW_NATIVE_REFS=true`. Đơn hàng thật chứa sản phẩm Amazon, đơn mô phỏng có hoàn hàng/giao dịch ví/khiếu nại, hoặc người mua Amazon kiêm người bán/nhân viên thì luôn từ chối, cần xử lý tay. Cửa hàng seed có dữ liệu thật (sản phẩm khác, voucher, đơn thật, hội thoại…) được giữ lại.

File đầu vào cần là JSON Lines, mỗi dòng một object; hỗ trợ `.jsonl`, `.json`, `.gz` và `.json.gz` khi nội dung bên trong là JSON Lines.
