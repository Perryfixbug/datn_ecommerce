# Tải ảnh/video lên Cloudinary

Người dùng chọn file từ máy; trình duyệt tải file **thẳng lên Cloudinary** và
nhận lại URL, rồi gửi URL đó vào các API nghiệp vụ hiện có (ảnh cửa hàng, ảnh
sản phẩm, CCCD, bằng chứng, ảnh đánh giá, video ngắn, banner trang chủ…). API
NestJS chỉ **ký** yêu cầu tải lên bằng `node:crypto`, không nhận file và không
dùng SDK Cloudinary. Mô hình dữ liệu không đổi: cột ảnh/video vẫn lưu URL.

> Mã nguồn: `apps/api/src/modules/uploads/` (ký), `apps/api/src/modules/media/`
> (cấu hình, chuyển ảnh tạm khi lưu), `apps/api/src/common/cloudinary-url.ts`,
> `apps/api/src/common/media-path.ts` (cấu trúc thư mục).
> Hợp đồng: `packages/api-spec/typespec/shop-uploads.tsp`, `admin-uploads.tsp`,
> `common/uploads.tsp`.

## 1. Tạo tài khoản và điền khóa

Chủ dự án tự tạo tài khoản và tự điền khóa; không commit giá trị thật.

1. Đăng ký tài khoản tại <https://cloudinary.com> (gói Free đủ cho phát triển).
2. Vào **Console → Settings → API Keys** (hoặc trang Dashboard) và lấy:
   - **Cloud name**
   - **API Key**
   - **API Secret** (bí mật, chỉ dùng phía server)
3. Điền vào `apps/api/.env` (mẫu khóa rỗng có trong `apps/api/.env.example`):

   ```sh
   CLOUDINARY_CLOUD_NAME=<cloud name>
   CLOUDINARY_API_KEY=<api key>
   CLOUDINARY_API_SECRET=<api secret>
   ```

4. Khởi động lại API (`pnpm --filter api dev`).

Thiếu bất kỳ biến nào thì API vẫn chạy bình thường, nhưng endpoint ký trả
`503 UPLOAD_UNAVAILABLE` và URL ảnh CCCD được trả nguyên văn (không ký). Không
cần tạo upload preset: mọi tham số đều được API ký.

## 2. Endpoint

| Endpoint                               | Người gọi                                                       | Body                                                                            |
| -------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `POST /api/v1/uploads/signature`       | Người mua (`NguoiMua`), người bán (`NguoiBan`)                  | `{ purpose, storeCode?, productCode?, caseCode?, orderCode?, videoId?, name? }` |
| `POST /api/v1/admin/uploads/signature` | Nhân viên có quyền sửa trang chủ (QuanTriVien, NhanVienVanHanh) | `{ "purpose": "homepage-media", name? }`                                        |

Hook sinh sẵn: `useShopUploadsCreateUploadSignature` (shop client) và
`useUploadsCreateUploadSignature` (admin client). Response là
`CommonUploadSignature` (OpenAPI `Common.UploadSignature`).

Mã lỗi: `401` chưa đăng nhập; `400 VALIDATION_ERROR` khi `purpose` sai hoặc có
trường lạ; `400 UPLOAD_CONTEXT_MISMATCH` khi gửi trường ngữ cảnh không thuộc
`purpose`; `403 FORBIDDEN` khi vai trò không được dùng `purpose` (hoặc nhân viên
thiếu quyền sửa trang chủ); `404 NOT_FOUND` khi mã ngữ cảnh không tồn tại hoặc
không thuộc người gọi; `503 UPLOAD_UNAVAILABLE` khi chưa cấu hình.

### Mục đích theo vai trò

| `purpose`        | Dùng cho                               | Người bán | Người mua | Loại  | `type`          |
| ---------------- | -------------------------------------- | :-------: | :-------: | ----- | --------------- |
| `store-image`    | Ảnh đại diện/bìa cửa hàng              |     ✓     |           | ảnh   | `upload`        |
| `store-banner`   | Banner trang trí cửa hàng              |     ✓     |           | ảnh   | `upload`        |
| `product-image`  | Ảnh sản phẩm                           |     ✓     |           | ảnh   | `upload`        |
| `variant-image`  | Ảnh biến thể                           |     ✓     |           | ảnh   | `upload`        |
| `video`          | Video ngắn của cửa hàng                |     ✓     |           | video | `upload`        |
| `video-cover`    | Ảnh bìa video ngắn                     |     ✓     |           | ảnh   | `upload`        |
| `identity`       | Ảnh CCCD hai mặt của chủ cửa hàng      |     ✓     |           | ảnh   | `authenticated` |
| `evidence`       | Bằng chứng hoàn hàng/khiếu nại/báo cáo |     ✓     |     ✓     | ảnh   | `upload`        |
| `review-image`   | Ảnh đánh giá sản phẩm                  |           |     ✓     | ảnh   | `upload`        |
| `homepage-media` | Banner/quảng cáo trang chủ (admin)     |     —     |     —     | ảnh   | `upload`        |

### Cấu trúc thư mục và tên file

Thư mục dùng **mã nghiệp vụ** (không lộ ID số), trừ thư mục CCCD riêng tư của
người bán. Tên file = loại + số thứ tự/slug (chữ thường không dấu) + đuôi ngẫu
nhiên 6 ký tự chống trùng, ví dụ `anh-2-x7k2q9`.

| Nội dung                    | public_id                                                                  |
| --------------------------- | -------------------------------------------------------------------------- |
| Ảnh cửa hàng / ảnh bìa      | `anha/cua-hang/<mã shop>/anh-cua-hang/anh-…`, `…/anh-bia-…`                |
| Banner cửa hàng             | `anha/cua-hang/<mã shop>/banner/banner-<n>-…`                              |
| Ảnh sản phẩm / biến thể     | `anha/cua-hang/<mã shop>/san-pham/<mã SP>/anh-<n>-…`, `…/bien-the-<tên>-…` |
| Video ngắn                  | `anha/cua-hang/<mã shop>/video/<id video>/video-…`, `…/anh-bia-…`          |
| Bằng chứng hồ sơ            | `anha/ho-so/<mã hồ sơ HH…/TC…/BC…/<mã đơn>-<n>>/bang-chung-<n>-…`          |
| CCCD (authenticated)        | `anha/nguoi-ban/<id người bán>/cccd-mat-truoc-…`, `…/cccd-mat-sau-…`       |
| Ảnh đánh giá                | `anha/danh-gia/<mã đơn shop>/anh-<n>-…`                                    |
| Banner/quảng cáo trang chủ  | `anha/trang-chu/banner-<tiêu đề>-…`, `…/quang-cao-<tiêu đề>-…`             |
| Ảnh tải khi chưa có bản ghi | `anha/tam/<id người dùng>/<purpose>/<ngẫu nhiên>`                          |

**Ngữ cảnh khi xin chữ ký.** Khi sửa bản ghi đã có mã, gửi kèm ngữ cảnh để file
vào thẳng thư mục cuối; API kiểm tra quyền sở hữu:

| `purpose`                        | Ngữ cảnh                                   | Quyền                                                          |
| -------------------------------- | ------------------------------------------ | -------------------------------------------------------------- |
| `store-image`, `store-banner`    | `storeCode`                                | Gian hàng của người bán                                        |
| `product-image`, `variant-image` | `productCode` (+ `storeCode` phải khớp)    | Sản phẩm thuộc gian hàng của người bán                         |
| `video`, `video-cover`           | `videoId` (+ `storeCode` phải khớp)        | Video thuộc gian hàng của người bán                            |
| `evidence`                       | `caseCode` (HH…, TC…, BC…, `<mã đơn>-<n>`) | Người mua là chủ hồ sơ; người bán chỉ HH/TC của gian hàng mình |
| `review-image`                   | `orderCode` (DS…)                          | Đơn shop của người mua                                         |
| `identity`                       | — (luôn vào thư mục của người bán)         | Người bán                                                      |
| `homepage-media` (admin)         | —                                          | Quyền sửa trang chủ                                            |

`name` (tùy chọn, tối đa 60 ký tự) thành slug trong tên file, ví dụ tên biến thể
hoặc `mat-truoc`/`mat-sau` cho CCCD.

**Không có ngữ cảnh** (đang tạo bản ghi mới, chưa có mã) thì file vào
`anha/tam/<id người dùng>/<purpose>/…`.

### Chuyển ảnh tạm khi lưu

Khi bấm Lưu/Gửi, service nghiệp vụ gọi `MediaService.commit`
(`apps/api/src/modules/media/media.service.ts`): mọi URL thuộc cloud đã cấu hình
nằm trong `anha/tam/<chính người gọi>/` được đổi tên bằng Cloudinary rename
(`POST https://api.cloudinary.com/v1_1/<cloud>/<resource_type>/rename`, ký bằng
secret, `overwrite=false`, giữ `type`) sang thư mục cuối, rồi lưu URL mới. URL
khác (đã ở thư mục cuối, cloud khác, ảnh tạm của người khác, seed, đường dẫn nội
bộ) đi qua nguyên văn.

- **Thứ tự an toàn:** gọi Cloudinary **trước** giao dịch DB (không giữ giao dịch
  mở khi gọi mạng). Với bản ghi mới, mã nghiệp vụ (CH…, SP…, HH…, BC…, ID video)
  được sinh trước giao dịch; mã/khóa của bản ghi đã có được đọc trước giao dịch.
  Nếu ghi DB lỗi, API đổi tên ngược lại (best effort) để URL tạm mà client đang
  giữ vẫn dùng được khi gửi lại.
- **Lỗi Cloudinary không chặn lưu:** rename lỗi thì giữ URL tạm và ghi cảnh báo
  log (không ghi secret).
- Khiếu nại mới dùng mã dự kiến `<mã đơn>-<n>`; gửi đồng thời có thể lệch số thứ
  tự nhưng chỉ ảnh hưởng tên thư mục.
- Áp dụng ở: đăng ký cửa hàng (ảnh + CCCD), hồ sơ chủ, sửa ảnh cửa hàng, giao diện
  (ảnh bìa/banner), tạo/sửa sản phẩm và thêm biến thể, tạo/sửa video ngắn, yêu
  cầu hoàn hàng, báo cáo/khiếu nại/bổ sung bằng chứng của người mua, người bán từ
  chối hoàn và bổ sung bằng chứng tranh chấp, đánh giá sản phẩm/cửa hàng, banner và
  quảng cáo trang chủ.

### Ảnh bìa video ngắn tự lấy

`coverImageUrl` của video ngắn là tùy chọn. Khi tạo mà bỏ trống/`null` và
video là Cloudinary của cloud đã cấu hình (type `upload`), API lưu khung hình
giây 1: `https://res.cloudinary.com/<cloud>/video/upload/so_1/<public_id>.jpg`,
lấy từ URL video **sau khi** đã chuyển khỏi thư mục tạm. Video ngoài hệ thống
không có ảnh bìa trả `400 COVER_IMAGE_REQUIRED`. Khi sửa: không gửi ảnh bìa thì
giữ nguyên, trừ khi ảnh bìa đang là khung hình tự lấy và video đổi (lấy lại từ
video mới); gửi `null` thì lấy khung hình từ video mới/hiện tại.

### Dọn ảnh tạm

Ảnh tạm không được lưu (người dùng bỏ dở form) vẫn nằm trong `anha/tam/`. Gợi ý:
dọn định kỳ thủ công trong Media Library (lọc thư mục/tiền tố `anha/tam/`, xóa
ảnh cũ hơn 1–2 ngày) hoặc dùng Admin API xóa theo tiền tố
`anha/tam/` khi cần. API chưa có tác vụ dọn tự động (chưa có scheduler).

Ở tài khoản Cloudinary dùng chế độ **dynamic folders**, public_id vẫn mang cấu
trúc trên (URL đúng thư mục) nhưng Media Library có thể hiển thị file ở thư mục
gốc vì API không gửi `asset_folder`.

## 3. Định dạng và dung lượng

| Loại  | Định dạng (`allowed_formats`) | Dung lượng tối đa (`maxBytes`) |
| ----- | ----------------------------- | ------------------------------ |
| Ảnh   | `jpg`, `jpeg`, `png`, `webp`  | 5 MB                           |
| Video | `mp4`, `webm`                 | 50 MB                          |

`allowed_formats` được ký nên Cloudinary từ chối định dạng khác. Chữ ký
Cloudinary **không có tham số giới hạn dung lượng** (upload preset cũng không),
nên `maxBytes` được thực thi ở ba lớp:

1. **Client** kiểm tra trước khi tải (`validateFile` trong `@shared/ui`), báo lỗi
   ngay mà không xin chữ ký.
2. **Thông báo tải lên**: khi có `CLOUDINARY_NOTIFICATION_URL`, API ký thêm
   `notification_url` vào mọi quyền tải lên (trả về trong `notificationUrl`;
   client gửi trường `notification_url` nguyên văn, bỏ hoặc sửa thì Cloudinary
   từ chối vì sai chữ ký). Sau mỗi lần tải, Cloudinary gọi
   `POST /api/v1/uploads/cloudinary-notification`; API kiểm tra
   `X-Cld-Signature` = SHA-1 hex của (thân gốc + `X-Cld-Timestamp` + API secret),
   timestamp không cũ quá 2 giờ (sai hoặc thiếu trả 401), rồi xóa (`destroy`,
   kèm `invalidate`) tệp trong thư mục `anha/` có `bytes` vượt giới hạn. API bật
   `rawBody` của NestFactory để có thân gốc.
3. **Khi lưu ảnh tạm**: phản hồi `rename` có `bytes`; tệp vượt giới hạn bị xóa,
   các tệp đã chuyển trong cùng lần lưu được đổi tên về thư mục tạm và API trả
   `400 FILE_TOO_LARGE`, không ghi bản ghi.

Tệp đã tải thẳng vào thư mục cuối (có ngữ cảnh) rồi mới bị xóa ở lớp 2 thì bản
ghi có thể còn URL hỏng; trường hợp này chỉ xảy ra khi client cố ý bỏ qua lớp 1.

## 4. Luồng tải lên

1. Client gọi endpoint ký với `purpose` phù hợp và nhận:
   `uploadUrl`, `cloudName`, `apiKey`, `timestamp`, `signature`, `publicId`,
   `resourceType`, `deliveryType`, `allowedFormats`, `maxBytes`.
2. Client POST `multipart/form-data` tới `uploadUrl`
   (`https://api.cloudinary.com/v1_1/<cloud>/<image|video>/upload`) với các
   trường, giữ đúng giá trị đã ký:

   | Trường            | Giá trị                    |
   | ----------------- | -------------------------- |
   | `file`            | file người dùng chọn       |
   | `api_key`         | `apiKey`                   |
   | `timestamp`       | `timestamp`                |
   | `signature`       | `signature`                |
   | `public_id`       | `publicId`                 |
   | `allowed_formats` | `allowedFormats.join(",")` |
   | `type`            | `deliveryType`             |

3. Cloudinary trả JSON; lấy `secure_url` và gửi vào trường URL của API nghiệp
   vụ như trước (ví dụ `imageUrl`, `idFrontUrl`, `evidenceUrls`).

Chữ ký hết hạn khoảng **1 giờ** sau `timestamp` (quy định của Cloudinary), nên
xin chữ ký ngay trước mỗi lần tải. Kiểm tra URL phía server giữ nguyên: API vẫn
nhận URL `https://` tuyệt đối và đường dẫn nội bộ của dữ liệu seed.

Thuật toán chữ ký (theo tài liệu Cloudinary "Generating authentication
signatures"): bỏ `file`, `cloud_name`, `resource_type`, `api_key`; sắp xếp các
tham số còn lại theo tên, nối `key=value` bằng `&`, nối thẳng API secret rồi lấy
SHA-1 hex. Kiểm thử dùng vector trong tài liệu Cloudinary (`apps/api/test/uploads.spec.ts`).

## 5. Ảnh CCCD riêng tư

- `purpose: "identity"` ký `type=authenticated`: ảnh không xem được qua URL
  công khai; mở URL gốc trả lỗi 401 từ Cloudinary.
- API lưu **URL gốc không chữ ký**. Khi trả hồ sơ chủ cho chính người bán
  (`GET/PUT /api/v1/seller/owner-profile`) và chi tiết cửa hàng cho nhân viên có
  quyền duyệt (`GET /api/v1/admin/stores/{storeId}`), API chèn chữ ký URL
  `s--<8 ký tự>--` để ảnh xem được. Nhân viên không có quyền duyệt vẫn nhận `null`.
- Chỉ URL `https://res.cloudinary.com/<cloud đã cấu hình>/<image|video>/authenticated/…`
  được ký; URL khác (seed, đường dẫn nội bộ, cloud khác, ảnh công khai) giữ nguyên.
- Khi ghi hồ sơ chủ, API bỏ phần `s--…--` khỏi URL Cloudinary, nên form điền sẵn
  gửi lại URL đã ký vẫn lưu đúng URL gốc.
- Chữ ký URL: 8 ký tự đầu của base64 an toàn URL (`+`→`-`, `/`→`_`) từ SHA-1 của
  `"<transformation>/<public_id kèm đuôi>" + API secret`; đoạn version `v123`
  không tham gia chữ ký (theo SDK Cloudinary). Giả định: đoạn trước version là
  transformation; URL không có version coi như toàn bộ là public_id (URL do
  Cloudinary trả khi tải lên luôn có version).
- Lưu ý: chữ ký URL của Cloudinary **không tự hết hạn** (URL hết hạn cần token
  auth của gói trả phí, chưa dùng). Ai có URL đã ký đều xem được, vì vậy API chỉ
  trả URL ký cho người có quyền và không ghi URL ký vào log hay dữ liệu lưu trữ.
  Đổi API secret sẽ vô hiệu mọi URL đã ký trước đó.

## 6. Frontend

- CSP của ba app cần cho phép `https://res.cloudinary.com` trong `img-src` và
  `media-src`, `https://api.cloudinary.com` trong `connect-src`. `img-src` cho
  phép thêm `https://images-na.ssl-images-amazon.com` để hiện ảnh sản phẩm mẫu
  nhập từ dataset Amazon.
- Proxy storefront/seller cần gắn access token cho đường dẫn `uploads`; admin đã
  gắn token cho `v1/admin/*`.

## 7. Xử lý sự cố

| Hiện tượng                              | Nguyên nhân thường gặp                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `503 UPLOAD_UNAVAILABLE`                | Thiếu một trong ba biến `CLOUDINARY_*` hoặc chưa khởi động lại API                         |
| Cloudinary trả `Invalid Signature`      | Client đổi/thiếu trường đã ký (`allowed_formats`, `type`, `public_id`) hoặc API secret sai |
| Cloudinary trả `Stale request`          | Chữ ký quá 1 giờ hoặc đồng hồ máy chủ lệch; xin chữ ký mới                                 |
| Cloudinary trả lỗi định dạng            | File không thuộc `allowedFormats`                                                          |
| Ảnh CCCD không hiển thị cho người duyệt | Thiếu cấu hình (URL không được ký) hoặc ảnh thuộc cloud khác                               |
| Trình duyệt chặn request/ảnh            | CSP chưa thêm miền Cloudinary                                                              |
