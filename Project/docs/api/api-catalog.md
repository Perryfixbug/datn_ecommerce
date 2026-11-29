# Danh mục API

## Quy ước trạng thái

Danh mục này ánh xạ các mã trong `docs/specs/functions.md` với nhóm API dự kiến. `planned` không có nghĩa endpoint đã tồn tại. Xem bảng tiến độ của từng nhóm để biết API nào đã có hợp đồng và handler.

## Bề mặt API

| Audience | Prefix tài liệu | Actor         | Trạng thái hiện tại                                      |
| -------- | --------------- | ------------- | -------------------------------------------------------- |
| Shop     | `/api/v1`       | Người mua     | Auth dùng chung và health đã triển khai                  |
| Admin    | `/api/v1`       | Nhân viên sàn | 43/44 mã đã triển khai; A-035 tạm bỏ qua                 |
| Seller   | `/api/v1`       | Người bán     | Auth dùng chung đã triển khai; API riêng chưa triển khai |

## Nhóm chức năng theo mã

| Dải mã      | Nhóm                            | Use case liên quan        | Tài liệu                                                      |
| ----------- | ------------------------------- | ------------------------- | ------------------------------------------------------------- |
| A-001–A-007 | Quản lý gian hàng               | U17                       | [Admin API](admin-api.md#1-quan-ly-gian-hang)                 |
| A-008–A-012 | Quản lý tài khoản               | U23                       | [Admin API](admin-api.md#2-quan-ly-tai-khoan)                 |
| A-013–A-016 | Kiểm duyệt sản phẩm             | U21                       | [Admin API](admin-api.md#3-kiem-duyet-san-pham)               |
| A-017–A-028 | Danh mục và trang chủ           | U19 và yêu cầu riêng      | [Admin API](admin-api.md#4-danh-muc-va-trang-chu)             |
| A-029–A-035 | Khiếu nại, báo cáo, khuyến mãi  | U20, U22 và yêu cầu riêng | [Admin API](admin-api.md#5-khieu-nai-bao-cao-va-khuyen-mai)   |
| A-036–A-041 | Thống kê toàn sàn               | U18                       | [Admin API](admin-api.md#6-thống-kê-toàn-sàn)                 |
| A-042–A-044 | Thông báo nhân viên             | U10                       | [Admin API](admin-api.md#7-thông-báo-nhân-viên)               |
| C-001–C-011 | Tài khoản và địa chỉ            | U4                        | [Shop API](shop-api.md#1-tài-khoản-và-địa-chỉ)                |
| C-012–C-019 | Khám phá sản phẩm và gian hàng  | U1, YC                    | [Shop API](shop-api.md#2-khám-phá-sản-phẩm-và-gian-hàng)      |
| C-020–C-029 | Chi tiết sản phẩm và giỏ hàng   | U2, U3                    | [Shop API](shop-api.md#3-chi-tiết-sản-phẩm-và-giỏ-hàng)       |
| C-030–C-037 | Đặt hàng và thanh toán          | U5, U7                    | [Shop API](shop-api.md#4-đặt-hàng-và-thanh-toán)              |
| C-038–C-043 | Theo dõi đơn và hoàn hàng       | U9                        | [Shop API](shop-api.md#5-theo-dõi-đơn-và-hoàn-hàng)           |
| C-044–C-045 | Đánh giá                        | U6                        | [Shop API](shop-api.md#6-đánh-giá)                            |
| C-046–C-054 | Nhắn tin, thông báo và chatbot  | U2, U8, U10, YC           | [Shop API](shop-api.md#7-nhắn-tin-thông-báo-và-chatbot)       |
| C-055–C-058 | Khiếu nại và báo cáo            | U22                       | [Shop API](shop-api.md#8-khiếu-nại-và-báo-cáo)                |
| C-059–C-066 | Ví điện tử có điều kiện         | U7                        | [Shop API](shop-api.md#9-ví-điện-tử-có-điều-kiện)             |
| S-001–S-007 | Tài khoản và hồ sơ              | U12                       | [Seller API](seller-api.md#1-tài-khoản-và-hồ-sơ)              |
| S-008–S-011 | Thông tin và giao diện cửa hàng | U14                       | [Seller API](seller-api.md#2-thông-tin-và-giao-diện-cửa-hàng) |
| S-012–S-019 | Sản phẩm và biến thể            | U11                       | [Seller API](seller-api.md#3-sản-phẩm-và-biến-thể)            |
| S-020–S-023 | Danh mục riêng cửa hàng         | U13                       | [Seller API](seller-api.md#4-danh-mục-riêng-cửa-hàng)         |
| S-024–S-031 | Đơn hàng và hoàn hàng           | U9                        | [Seller API](seller-api.md#5-đơn-hàng-và-hoàn-hàng)           |
| S-032–S-037 | Đánh giá và nhắn tin            | U6, U8                    | [Seller API](seller-api.md#6-đánh-giá-và-nhắn-tin)            |
| S-038–S-044 | Thông báo và yêu cầu hỗ trợ     | U10, U22                  | [Seller API](seller-api.md#7-thông-báo-và-yêu-cầu-hỗ-trợ)     |
| S-045–S-051 | Doanh thu và thống kê           | U15                       | [Seller API](seller-api.md#8-doanh-thu-và-thống-kê)           |
| S-052–S-062 | Marketing                       | U16                       | [Seller API](seller-api.md#9-marketing)                       |
| S-063–S-070 | Ví điện tử có điều kiện         | U7                        | [Seller API](seller-api.md#10-ví-điện-tử-có-điều-kiện)        |

## Endpoint dùng chung đã triển khai

| Method | Path                   | Operation ID | Audience            | Nguồn                                          | Trạng thái    |
| ------ | ---------------------- | ------------ | ------------------- | ---------------------------------------------- | ------------- |
| `GET`  | `/api/v1/health`       | `getHealth`  | Shop, admin         | `packages/api-spec/typespec/common/health.tsp` | `implemented` |
| `POST` | `/api/v1/auth/login`   | `login`      | Shop, admin, seller | `packages/api-spec/typespec/shop.tsp`          | `implemented` |
| `POST` | `/api/v1/auth/logout`  | `logout`     | Shop, admin, seller | `packages/api-spec/typespec/shop.tsp`          | `implemented` |
| `GET`  | `/api/v1/auth/me`      | `me`         | Shop, admin, seller | `packages/api-spec/typespec/shop.tsp`          | `implemented` |
| `POST` | `/api/v1/auth/refresh` | `refresh`    | Shop, admin, seller | `packages/api-spec/typespec/shop.tsp`          | `implemented` |

## Quy tắc đọc danh mục

Một mã chức năng có thể được thực hiện bởi nhiều operation hoặc kết hợp trong một workflow. Không tạo endpoint riêng chỉ vì một dòng trong `functions.md`. Path, request/response, lỗi và quyền chỉ trở thành contract sau khi được chốt trong TypeSpec.
