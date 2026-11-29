# Chuẩn bị triển khai API Shop và Seller

Xem [Shop API](shop-api.md), [Seller API](seller-api.md) và [biên bản quyết định](shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026). Các kiểu frontend dưới đây phục vụ phát triển giao diện. TypeSpec sẽ xác định hợp đồng HTTP chính thức.

## Đối chiếu các màn đã gọi API

| Nhóm              | Route dự kiến hoặc đã có                                                                                                          | Yêu cầu cho hợp đồng                                                                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth              | `POST /api/v1/auth/register`, `POST /api/v1/seller/auth/register`. Dùng Auth chung cho login, refresh, me, logout.                | Đăng ký theo vai trò của endpoint và không cần xác minh. Với POST Auth dùng chung, OpenAPI hiện khai báo 200 và handler trả 201. Cần đồng bộ trước khi sinh client cho phần đăng ký.                      |
| Catalog Shop      | Frontend gọi `GET /api/v1/products`, `GET /api/v1/search`, `GET /api/v1/products/{productId}`.                                    | Xác định route danh sách sản phẩm cho trang chủ và ánh xạ C-012/C-015. Chốt projection thẻ sản phẩm, biến thể, bộ lọc và cursor. Cấu hình trang chủ công khai dùng dữ liệu đã publish.                    |
| Sổ địa chỉ và giỏ | `GET /api/v1/me/addresses`, `GET /api/v1/cart`, `POST/PATCH/DELETE /api/v1/cart/items…`.                                          | Frontend checkout cần danh sách địa chỉ của phiên. Giỏ nhóm theo gian hàng. Chốt xử lý gộp dòng, kiểm tra tồn và trường tiền theo quy ước chung.                                                          |
| Checkout          | `POST /api/v1/checkout/preview`, `POST /api/v1/orders`, luồng VNPay tại C-035.                                                    | Frontend hiện nhận tổng tiền và phương thức khả dụng từ báo giá. Chốt khi nào tạo giao dịch VNPay, cách trả URL và cấu trúc đơn chính/đơn shop. Cùng một khóa idempotency và payload chỉ tạo một kết quả. |
| Đơn người mua     | `GET /api/v1/orders`, `GET /api/v1/orders/{orderId}/stores/{storeId}`, POST tới `cancellation` hoặc `receipt` dưới đơn shop.      | Danh sách theo đơn shop, trả cursor. Chi tiết gồm địa chỉ, chi phí và timeline. Đề xuất `availableActions` tính phía server. Backend kiểm tra lại quyền và trạng thái khi ghi.                            |
| Thông báo         | `GET /api/v1/notifications`, GET chi tiết, POST đánh dấu từng mục và `read-all`. Seller có prefix `/api/v1/seller/notifications`. | Chuẩn hóa `items`, `nextCursor`, `unreadCount`, `updatedCount`. GET chi tiết Shop/Seller chỉ đọc. Kiểm tra quyền đối tượng liên quan trước khi cung cấp đích điều hướng.                                  |
| Kênh người bán    | `GET /api/v1/seller/stores`, `GET /api/v1/seller/stores/{storeId}/products`, `GET /api/v1/seller/stores/{storeId}/orders`.        | Đơn và sản phẩm theo gian hàng sở hữu. Chốt số tổng hợp trên thẻ shop và cấp quyền bán độc lập cho mỗi gian hàng.                                                                                         |
| Ví                | `GET /api/v1/wallet` và giao dịch người mua, `GET /api/v1/seller/wallet` và giao dịch người bán.                                  | Số dư riêng theo vai trò. Ví Buyer nhận tiền hoàn COD và trả cả checkout nếu đủ. Ví Seller chỉ đọc. Đối soát tiền tạm giữ và giải ngân theo đơn shop.                                                     |

## Trình tự viết TypeSpec và backend

1. **Tài khoản và dữ liệu đọc.** Đăng ký, địa chính, địa chỉ, gian hàng sở hữu và catalog công khai. Xác nhận trạng thái gian hàng và khả năng công bố sản phẩm.
2. **Quản trị tài nguyên Seller.** Hồ sơ và xét duyệt từng gian hàng, danh mục hai cấp, sản phẩm và biến thể. Đồng bộ Admin về duyệt theo gian hàng và khóa sản phẩm theo báo cáo.
3. **Giao dịch xuyên vai trò.** Báo giá, giữ tồn, tạo đơn, COD/VNPay/Ví Anhà, giao/nhận, hoàn hàng và quyết toán. Một giao dịch checkout có thể bao gồm nhiều đơn shop. Ghi nhận tiền có định danh nguồn, xử lý lặp và trạng thái riêng.
4. **Thông báo, hỗ trợ và báo cáo.** Có thể chạy song song theo phần hạ tầng và nguồn dữ liệu đã sẵn sàng. Tách video ngắn khỏi livestream. Dùng A-036–A-041 làm căn cứ cho thống kê Seller theo phạm vi shop.

Mỗi đợt chốt request/response, mã lỗi, phân quyền và điều kiện trạng thái trong TypeSpec, chạy codegen rồi nối frontend bằng client sinh. Đối chiếu bằng test HTTP và kịch bản UI, gồm truy cập sai chủ sở hữu, lỗi phiên, phân trang và retry thao tác ghi.

## Các quyết định còn ảnh hưởng hợp đồng

| Điểm còn mở                                                                                           | Các phần bị ảnh hưởng                                             |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Điều kiện và hạn hủy, mốc SLA hoàn hàng, nhận hàng trả và cách nhận bằng chứng.                       | C-040–C-043, S-026–S-031, hiệu lực tài chính sau A-033.           |
| Hoàn tiền cho đơn đã thanh toán bằng Ví Anhà. Đề xuất hoàn vào chính ví đã ghi nợ.                    | C-034, C-043 và sổ giao dịch ví.                                  |
| Vòng đời báo giá, voucher, thời điểm tạo phiên VNPay và thất bại thanh toán.                          | C-030–C-037 và trạng thái đơn nhiều shop.                         |
| Trạng thái duyệt cấp gian hàng, dữ liệu hồ sơ, xử lý hồ sơ bị từ chối và quyền báo cáo/khóa sản phẩm. | S-003/S-008, S-013/S-014 và Admin A-004/A-005, A-013–A-016/A-032. |
| Quy tắc tên trùng và đường breadcrumb chính khi một sản phẩm thuộc nhiều nhánh.                       | C-020, S-020–S-023.                                               |
| Chỉ số đặc thù Seller trên Figma, media video ngắn và tích hợp livestream.                            | S-045–S-051, S-055–S-062 và chức năng người xem.                  |

## Kế hoạch từng phiên API

**Một phiên ứng với một cặp method/path.** Thứ tự dưới đây ưu tiên những màn đã có frontend và những endpoint có thể nghiệm thu độc lập. Một dòng đại diện cho một phiên. Các endpoint Auth chung đã có handler được dùng lại.

| Phiên | Endpoint (sau tiền tố `/api/v1`)                   | Đánh giá chính                                                                                            |
| ----- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 01    | `GET /me/addresses`                                | Sổ địa chỉ chỉ trả dữ liệu của Buyer đang đăng nhập, kiểm tra hai tài khoản và trường hợp danh sách rỗng. |
| 02    | `POST /auth/register`                              | Tạo Buyer, kiểm tra đầu vào và email trùng, xác minh có thể đăng nhập bằng Auth chung.                    |
| 03    | `POST /seller/auth/register`                       | Tạo Seller, kiểm tra đầu vào, email trùng và quyền bán theo trạng thái gian hàng.                         |
| 04    | `POST /me/addresses`                               | Tạo địa chỉ thuộc Buyer hiện tại, xác thực dữ liệu địa chính theo hợp đồng địa chỉ.                       |
| 05    | `PATCH /me/addresses/{addressId}`                  | Sửa đúng địa chỉ sở hữu, kiểm tra dữ liệu của tài khoản khác giữ nguyên.                                  |
| 06    | `POST /me/addresses/{addressId}/default`           | Cập nhật mặc định nguyên tử, gọi lặp và cập nhật song song.                                               |
| 07    | `DELETE /me/addresses/{addressId}`                 | Chặn xóa chéo quyền, giữ snapshot địa chỉ trong đơn và dùng quy tắc đã chốt khi xóa địa chỉ mặc định.     |
| 08    | `GET /seller/stores`                               | Chỉ liệt kê gian hàng của Seller hiện tại, tổng số cùng phạm vi.                                          |
| 09    | `GET /seller/stores/{storeId}`                     | Kiểm tra sở hữu, trả trạng thái kinh doanh và xét duyệt theo hợp đồng.                                    |
| 10    | `GET /seller/stores/{storeId}/products`            | Kiểm tra sở hữu, bộ lọc, giá/tồn theo biến thể và cursor.                                                 |
| 11    | `GET /products`                                    | Chỉ trả sản phẩm đủ điều kiện công khai, giá VND dạng chuỗi và cursor ổn định.                            |
| 12    | `GET /products/{productId}`                        | Kiểm tra trạng thái công khai và hợp đồng ảnh, biến thể của trang chi tiết.                               |
| 13    | `GET /search`                                      | Lọc theo từng loại kết quả, mã tỉnh/thành, tồn kho, khoảng giá và phân trang theo hợp đồng.               |
| 14    | `GET /orders`                                      | Danh sách theo đơn shop của Buyer, kiểm tra thứ tự và cursor khi đơn chính có nhiều shop.                 |
| 15    | `GET /orders/{orderId}/stores/{storeId}`           | Kiểm tra hai ID và ownership, snapshot, khoản tiền, nhật ký cùng quyền thao tác có thật.                  |
| 16    | `GET /seller/stores/{storeId}/orders`              | Giới hạn theo Seller và shop. So sánh tổng tiền với chi tiết Buyer của cùng đơn shop.                     |
| 17    | `GET /notifications`                               | Buyer chỉ đọc thông báo của mình, kiểm tra bộ lọc và số chưa đọc.                                         |
| 18    | `GET /notifications/{notificationId}`              | Đọc chi tiết theo quyền, giữ nguyên trạng thái đã đọc.                                                    |
| 19    | `POST /notifications/{notificationId}/read`        | Đánh dấu đúng mục, gọi lặp, chặn ghi chéo chủ sở hữu.                                                     |
| 20    | `POST /notifications/read-all`                     | Cập nhật theo tài khoản hiện tại, kiểm tra số mục thay đổi.                                               |
| 21    | `GET /seller/notifications`                        | Giới hạn theo Seller, kiểm tra lọc và cursor.                                                             |
| 22    | `GET /seller/notifications/{notificationId}`       | Kiểm tra quyền Seller và GET chỉ đọc.                                                                     |
| 23    | `POST /seller/notifications/{notificationId}/read` | Đánh dấu đúng mục thuộc Seller và kiểm tra gọi lặp.                                                       |
| 24    | `POST /seller/notifications/read-all`              | Kiểm tra số mục thay đổi và dữ liệu của các tài khoản khác.                                               |

Sau phiên 24, xếp tiếp từng **method/path** từ bảng Shop/Seller theo thứ tự phụ thuộc: hồ sơ và tài nguyên Seller → giỏ hàng → báo giá → tạo đơn và xác nhận thanh toán → giao/nhận, hoàn hàng và quyết toán → báo cáo, tin nhắn và video. Với mỗi API ghi, chốt điều kiện nghiệp vụ ảnh hưởng trực tiếp đến endpoint trước khi bắt đầu phiên. Dùng danh sách điểm còn mở ở trên để theo dõi các phần chờ review.

### Quy trình và đầu ra mỗi phiên

1. **Chốt hợp đồng** của đúng endpoint dựa trên tài liệu, màn frontend và schema hiện tại. Ghi method/path, input/output, lỗi, quyền và trạng thái. Rà API phụ thuộc và sự tương thích với Admin.
2. **Viết code** TypeSpec, chạy codegen, gắn validation, controller, service và đăng ký module. Rà diff để phát hiện artifact của endpoint hoặc audience khác phát sinh do codegen.
3. **Kiểm thử** bằng HTTP qua NestJS và Supertest. Có ca thành công và lỗi đầu vào. Với dữ liệu riêng, kiểm tra thiếu token, sai vai trò, hai chủ sở hữu và dữ liệu giữ nguyên khi bị từ chối. Với thao tác tiền/tồn, kiểm tra retry và cập nhật đồng thời theo tính chất endpoint. Chạy typecheck và lint.
4. **Đánh giá cuối phiên.** Ghi endpoint, phạm vi, kết quả test, độ tương thích với frontend, điều kiện vận hành và các phần chưa kiểm chứng. Kết quả kiểm thử với mock ghi rõ là mock. Nếu chưa có PostgreSQL test, ghi rõ phần truy vấn và ràng buộc DB chưa được nghiệm thu. Dừng ở endpoint vừa làm để review trước khi bắt đầu phiên kế tiếp.
