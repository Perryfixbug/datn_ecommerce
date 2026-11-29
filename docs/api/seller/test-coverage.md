# Đối chiếu kiểm thử Seller API

| Mã hoặc nhóm    | Route                                              | Kiểm thử hiện có                                                                    |
| --------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| S-002           | `POST /api/v1/auth/login`                          | Kiểm tra đầu vào, mật khẩu, vai trò tài khoản và lỗi lưu phiên.                     |
| S-007           | `POST /api/v1/auth/logout`                         | Thu hồi refresh token và access token, gọi lại không tạo lỗi.                       |
| Auth dùng chung | `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me` | Luân chuyển refresh token, từ chối token cũ hoặc hết hạn, xác thực danh tính phiên. |

[Suite Auth HTTP](../../../apps/api/test/auth-http.spec.ts) dùng mật khẩu và JWT thật với Prisma/Redis giả lập. Kịch bản đăng nhập thành công dùng fixture `NguoiMua`. Quyền riêng của người bán và các handler nghiệp vụ Seller chưa có suite tương ứng. Test hiện có ghi nhận các route Auth POST trả `201` và OpenAPI khai báo `200`.

### Tài khoản và hồ sơ

[Kiểm thử HTTP](../../../apps/api/test/buyer-account.spec.ts) bao phủ đăng ký đúng vai trò, email trùng, quyền đọc/sửa hồ sơ, mật khẩu hiện tại, cấp và dùng OTP theo vai trò, phát lại OTP, đăng nhập bằng mật khẩu mới và thu hồi access token. Prisma, Redis và SMTP dùng giả lập.

### Thông tin và giao diện cửa hàng

[Kiểm thử HTTP](../../../apps/api/test/seller-stores.spec.ts) bao phủ quyền sở hữu, trạng thái duyệt, cập nhật trường công khai, khóa gian hàng, phương án lưu riêng cho desktop/mobile và danh sách sản phẩm/danh mục hợp lệ theo gian hàng. Prisma và Redis dùng giả lập.

### Sản phẩm và biến thể

[Kiểm thử Seller](../../../apps/api/test/seller-products.spec.ts) bao phủ quyền sở hữu, tự đăng bán, khóa, xóa mềm, đơn đang xử lý, trùng phân loại và cập nhật tồn theo phiên bản. [Kiểm thử báo cáo Admin](../../../apps/api/test/admin-reports.spec.ts) xác nhận khóa có ghi audit và rollback khi xử lý báo cáo thất bại. Hai suite dùng Prisma giả lập.

S-018 kiểm tra lưu riêng theo biến thể, khoảng chồng nhau, giá sỉ vượt giá lẻ, phiên bản cũ, xóa cấu hình và giảm giá lẻ sau khi xóa cấu hình.

### Danh mục riêng cửa hàng

[Kiểm thử HTTP danh mục](../../../apps/api/test/seller-catalog-http.spec.ts) bao phủ cả bốn endpoint. Các ca kiểm tra quyền sở hữu, danh sách trống, đếm sản phẩm chưa xóa, giới hạn hai cấp, tên trùng, thay liên kết và xóa nhánh giữ sản phẩm. [Kiểm thử service](../../../apps/api/test/seller-catalog.spec.ts) bổ sung kiểm tra thứ tự xóa liên kết, xóa nhánh và dọn cấu hình hiển thị. Prisma và Redis dùng giả lập.
