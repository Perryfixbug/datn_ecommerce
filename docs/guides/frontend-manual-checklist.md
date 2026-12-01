# Checklist kiểm tra giao diện frontend

Checklist kiểm tra thủ công **giao diện** các màn hình đang có trên storefront,
kênh người bán (apps/seller) và admin. Giai đoạn này chưa kiểm tra API: chạy frontend không cần backend, dùng
phiên xem trước để vào được trang cần đăng nhập. Cột "Endpoint tương ứng" chỉ để
tham chiếu cho đợt kiểm tra API sau.

Đối chiếu thiết kế: [Figma Anha](https://www.figma.com/design/zrYJwYamW161iC8fMboYBo/Anha),
các section **Giao diện Người Mua**, **Giao diện Người Bán**, **Giao diện Nhân
Viên Sàn** và **Chung**.

## 1. Chạy frontend (không cần backend)

1. Cài dependency ở thư mục gốc: `pnpm install`.
2. Có sẵn `apps/storefront/.env.local`, `apps/seller/.env.local` và
   `apps/admin/.env.local` theo `.env.example` của từng app
   (`BACKEND_URL=http://localhost:4000`, `NEXT_PUBLIC_APP_URL` lần lượt là
   `http://localhost:3000`, `http://localhost:3001` và `http://localhost:3002`;
   storefront có thêm `NEXT_PUBLIC_SELLER_URL=http://localhost:3001`, seller có
   `NEXT_PUBLIC_STOREFRONT_URL=http://localhost:3000`).
3. Bật phiên xem trước bằng `PREVIEW_AUTH=1` (chỉ có tác dụng ở chế độ dev),
   thêm vào `.env.local` hoặc truyền khi chạy:

   ```sh
   # Git Bash
   PREVIEW_AUTH=1 pnpm --filter storefront dev   # http://localhost:3000
   PREVIEW_AUTH=1 pnpm --filter seller dev       # http://localhost:3001
   PREVIEW_AUTH=1 pnpm --filter admin dev        # http://localhost:3002
   ```

   - Storefront: phiên xem trước có vai trò **người mua**. Liên kết cũ
     `/seller/...` chuyển sang kênh người bán. Bỏ `PREVIEW_AUTH` để xem giao
     diện khi chưa đăng nhập.
   - Kênh người bán: phiên xem trước có vai trò **người bán**, vào được mọi
     trang sau đăng nhập.
   - Admin: phiên xem trước vào được mọi trang sau đăng nhập.

4. Không chạy API thì các vùng dữ liệu sẽ hiện trạng thái **lỗi / chưa có dữ
   liệu**. Đó là trạng thái cần kiểm tra trong đợt này. Dữ liệu thật kiểm tra ở
   đợt API.

## 2. Tiêu chí chung cho mọi màn hình

Áp dụng cho từng trang trước khi xem các mục riêng ở bảng bên dưới.

| ☐   | Tiêu chí                | Cách kiểm tra                                                                                                |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| ☐   | Bố cục khớp Figma       | Đặt cửa sổ 1440 px, so khoảng cách, thứ tự khối, căn lề với frame tương ứng                                  |
| ☐   | Màu, font, cỡ chữ       | Nền kem, chữ đậm nâu đen, màu nhấn xanh lá; font Inter, tiêu đề lớn đúng cỡ                                  |
| ☐   | Đầu trang và chân trang | Logo, menu, ô tìm kiếm, biểu tượng tài khoản; chân trang đủ các cột                                          |
| ☐   | Liên kết điều hướng     | Bấm từng mục menu, logo, nút; không có liên kết chết hoặc dẫn sai trang                                      |
| ☐   | Trạng thái đang tải     | Có chữ hoặc khung chờ khi dữ liệu đang tải, không nhảy bố cục                                                |
| ☐   | Trạng thái rỗng / lỗi   | Không có backend: hiện thông báo rõ ràng, bố cục giữ nguyên, không trắng trang                               |
| ☐   | Responsive              | Thu cửa sổ về khoảng 390 px (DevTools → Toggle device toolbar): không cuộn ngang, menu và bảng vẫn dùng được |
| ☐   | Hover / focus           | Rê chuột và dùng phím Tab: nút, liên kết, thẻ có trạng thái hover và viền focus nhìn thấy được               |
| ☐   | Chính tả, ngôn ngữ      | Văn bản tiếng Việt có dấu đúng, không lẫn chữ tiếng Anh hoặc chữ demo                                        |
| ☐   | Console                 | DevTools → Console không có lỗi đỏ từ React/Next (bỏ qua lỗi mạng do chưa chạy API)                          |

## 3. Storefront — người mua (`http://localhost:3000`)

| ☐   | Màn hình                            | Frame Figma                        | Điểm cần kiểm tra giao diện                                                                                                                                                                                                                         | Endpoint tương ứng (chưa kiểm tra)                               |
| --- | ----------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| ☐   | Trang chủ `/`                       | Trang chủ                          | Đầu trang (Anhà, Khám phá, Kênh người bán, tìm kiếm, Đăng nhập/Đăng ký hoặc Tài khoản); banner; "Danh mục nổi bật"; "Khám phá danh mục sản phẩm"; lưới sản phẩm; khi không có dữ liệu hiện "Không thể tải sản phẩm…" hoặc "Chưa tìm thấy sản phẩm." | `GET /api/v1/products`                                           |
| ☐   | Tìm kiếm `/?q=ghe`                  | Tìm kiếm · Sản phẩm                | Nhập từ khóa ở ô tìm kiếm, nhấn Enter: tiêu đề đổi thành "Kết quả cho “ghe”", từ khóa giữ trong ô                                                                                                                                                   | `GET /api/v1/search`                                             |
| ☐   | Đăng nhập `/login`                  | Đăng nhập                          | Tiêu đề, ô email và mật khẩu, nút hiện/ẩn mật khẩu, nút đăng nhập, liên kết đăng ký. Bấm đăng nhập khi để trống: lỗi hiện dưới từng ô (kiểm tra phía client, không cần API)                                                                         | `POST /api/v1/auth/login`                                        |
| ☐   | Đăng ký người mua `/register`       | Đăng ký                            | Ô email, số điện thoại, mật khẩu, xác nhận mật khẩu; nhập hai mật khẩu khác nhau: báo không khớp; liên kết về đăng nhập                                                                                                                             | `POST /api/v1/auth/register`                                     |
| ☐   | Liên kết cũ `/register?role=seller` | —                                  | Chuyển sang `http://localhost:3001/register` (đăng ký người bán ở apps/seller)                                                                                                                                                                      | —                                                                |
| ☐   | Chi tiết sản phẩm `/products/1`     | Chi tiết sản phẩm                  | Ảnh, tên, giá, "Phân loại", chọn số lượng, nút thêm vào giỏ, "Mô tả sản phẩm"; khi không có dữ liệu hiện thông báo thay vì trang lỗi                                                                                                                | `GET /api/v1/products/{productId}`, `POST /api/v1/cart/items`    |
| ☐   | Giỏ hàng `/cart`                    | Giỏ hàng                           | Thanh bước "1. Giỏ hàng", tiêu đề "Giỏ hàng", khối "Tóm tắt đơn hàng" với "Tiền hàng đã chọn"; trạng thái "Đang tải giỏ hàng…" rồi rỗng/lỗi                                                                                                         | `GET /api/v1/cart`, `PATCH`/`DELETE /api/v1/cart/items/{itemId}` |
| ☐   | Thanh toán `/checkout`              | Chọn địa chỉ giao hàng, Thanh toán | Thanh bước tới "4. Thanh toán"; khối "Địa chỉ nhận hàng" ("Đang tải địa chỉ…", "Chưa có địa chỉ giao hàng.", nút "Chọn địa chỉ"); "Tóm tắt đơn hàng"                                                                                                | `GET /api/v1/me/addresses`                                       |
| ☐   | Lịch sử đơn `/orders`               | Lịch sử đơn hàng                   | Tab lọc trạng thái ("Tất cả"…), danh sách đơn; rỗng: "Bạn chưa có đơn hàng phù hợp."                                                                                                                                                                | `GET /api/v1/orders`                                             |
| ☐   | Chi tiết đơn `/orders/1/stores/1`   | Chi tiết đơn hàng · \*             | "Nhật ký đơn hàng", "Địa chỉ giao hàng", "Tóm tắt thanh toán", "Tổng tiền đơn", nút hủy / đã nhận (nếu hiện)                                                                                                                                        | `GET /api/v1/orders/{orderId}/stores/{storeId}`                  |
| ☐   | Thông báo `/notifications`          | Thông báo                          | Danh sách thông báo, trạng thái "Đang tải thông báo…" rồi rỗng/lỗi                                                                                                                                                                                  | `GET /api/v1/notifications`                                      |

## 4. Kênh người bán (`http://localhost:3001`, cần `PREVIEW_AUTH=1`)

Tuyến nằm ở gốc ứng dụng seller (không còn tiền tố `/seller`). Trang công khai:
`/login`, `/register`, `/forgot-password`; mọi trang khác cần phiên người bán
(cookie `anha-seller.session`).

| ☐   | Màn hình                                | Frame Figma           | Điểm cần kiểm tra giao diện                                                   | Endpoint tương ứng (chưa kiểm tra)             |
| --- | --------------------------------------- | --------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- |
| ☐   | Điều hướng người bán                    | Tổng quan (thanh bên) | Menu: Cửa hàng của tôi, Sản phẩm, Đơn hàng, Ví Anhà; mục đang mở được tô sáng | —                                              |
| ☐   | Cửa hàng của tôi `/stores`              | Danh sách cửa hàng    | Danh sách/bảng gian hàng, trạng thái lỗi khi không có API                     | `GET /api/v1/seller/stores`                    |
| ☐   | Sản phẩm `/products?store=900000000201` | Danh sách sản phẩm    | Bảng sản phẩm, phân trang; bỏ `?store=` thì hiện yêu cầu chọn gian hàng       | `GET /api/v1/seller/stores/{storeId}/products` |
| ☐   | Đơn hàng `/orders?store=900000000201`   | Đơn hàng              | Bảng đơn hàng, phân trang, trạng thái rỗng/lỗi                                | `GET /api/v1/seller/stores/{storeId}/orders`   |
| ☐   | Ví `/wallet`                            | Ví Anhà               | Khối số dư, bảng lịch sử giao dịch, trạng thái rỗng/lỗi                       | `GET /api/v1/seller/wallet`, `/transactions`   |
| ☐   | Đăng ký người bán `/register`           | Đăng ký (Người Bán)   | Ảnh ghép #AnhaSeller, form email/số điện thoại/mật khẩu, liên kết đăng nhập   | `POST /api/v1/seller/auth/register`            |

## 5. Admin — nhân viên sàn (`http://localhost:3002`, cần `PREVIEW_AUTH=1`)

| ☐   | Màn hình                                | Frame Figma                                 | Điểm cần kiểm tra giao diện                                                                                                                                                                                   | Endpoint tương ứng (chưa kiểm tra)                          |
| --- | --------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| ☐   | Đăng nhập `/login` (tắt `PREVIEW_AUTH`) | Đăng nhập (section Giao diện Nhân Viên Sàn) | Ô email, mật khẩu, nút đăng nhập; lỗi khi để trống                                                                                                                                                            | `POST /api/v1/auth/login`                                   |
| ☐   | Điều hướng admin                        | Tổng quan (thanh bên)                       | Thanh bên chia nhóm: Tổng quan; Vận hành (Gian hàng, Tài khoản, Khiếu nại); Nội dung (Danh mục sàn, Trang chủ & Banner); Giám sát (Thống kê, Lịch sử xử lý, Thông báo); lời chào "Xin chào," và nút đăng xuất | —                                                           |
| ☐   | Tổng quan `/dashboard`                  | Tổng quan                                   | Các thẻ chỉ số, biểu đồ, bảng xếp hạng, danh sách gian hàng; trạng thái lỗi từng khối                                                                                                                         | `GET /api/v1/admin/analytics/*`, `GET /api/v1/admin/stores` |
| ☐   | Thống kê `/analytics`                   | Thống kê                                    | Bộ lọc thời gian, các khối tài chính / vận hành / xếp hạng                                                                                                                                                    | `GET /api/v1/admin/analytics/*`                             |
| ☐   | Tài khoản `/accounts`                   | Tài khoản                                   | Bảng tài khoản, tab vai trò, khung chi tiết khi chọn một dòng                                                                                                                                                 | `GET /api/v1/admin/accounts`, `/{accountId}`                |
| ☐   | Gian hàng `/stores`                     | Gian hàng, Xét duyệt gian hàng              | Bảng gian hàng, nhãn trạng thái, khung chi tiết                                                                                                                                                               | `GET /api/v1/admin/stores`, `/{storeId}`                    |
| ☐   | Danh mục sàn `/categories`              | Danh mục sàn                                | Cây danh mục, trạng thái hiển thị                                                                                                                                                                             | `GET /api/v1/admin/catalog/categories`                      |
| ☐   | Trang chủ & banner `/homepage`          | Trang chủ & Banner                          | Danh sách thành phần, banner, quảng cáo                                                                                                                                                                       | `GET /api/v1/admin/homepage`                                |
| ☐   | Khiếu nại `/cases`                      | Khiếu nại                                   | Bảng hồ sơ, khung chi tiết hồ sơ                                                                                                                                                                              | `GET /api/v1/admin/cases`, `/{caseId}`                      |
| ☐   | Lịch sử xử lý `/case-history`           | Lịch sử xử lý                               | Ô nhập mã hồ sơ; để trống không gọi dữ liệu; nhập mã thì hiện dòng thời gian hoặc lỗi                                                                                                                         | `GET /api/v1/admin/case-history`                            |
| ☐   | Thông báo `/notifications`              | Thông báo                                   | Danh sách thông báo, số chưa đọc                                                                                                                                                                              | `GET /api/v1/admin/notifications`                           |

## 6. Không thuộc phạm vi

- Trang boilerplate cũ, chưa thuộc thiết kế Anhà: admin `billing`,
  `integrations`, `projects`, `settings`, `subscriptions`, `users`; storefront
  nhóm `(app)` gồm `apps`, `billing`, `dashboard`, `documentation`, `members`,
  `settings`, `support`, `usage`.
- Màn có trong Figma nhưng chưa code (người mua: tìm kiếm cửa hàng, gian hàng,
  voucher, hồ sơ, sổ địa chỉ, ví, hoàn hàng, đánh giá, livestream…; người bán:
  thông tin/trang trí cửa hàng, thêm sản phẩm, danh mục, hoàn hàng, đánh giá,
  voucher, video ngắn, thống kê, tin nhắn, tài khoản).

## 7. Ghi nhận lỗi giao diện

| Ngày | Màn hình | Kích thước màn | Mô tả lỗi | So với Figma | Ảnh chụp |
| ---- | -------- | -------------- | --------- | ------------ | -------- |
|      |          |                |           |              |          |
