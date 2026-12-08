# C-054 Trao đổi với chatbot

Trạng thái **ĐÃ LÀM** — chatbot dùng Gemini API (gói miễn phí) và RAG theo [R-27](../shop-seller-alignment.md#quyết-định-sau-review-ngày-29112026). Xem [tiến độ Shop API](../shop-api.md#tổng-quan-tiến-độ).

| Trường                     | Nội dung                                                        |
| -------------------------- | --------------------------------------------------------------- |
| Mã chức năng               | [C-054](../../specs/functions.md#L203)                          |
| Tham chiếu nghiệp vụ       | YC chatbot; R-27                                                |
| Actor                      | Người mua                                                       |
| Method/path                | `POST /api/v1/chatbot/messages`                                 |
| Operation                  | `ShopChatbot_ask`                                               |
| Xác thực và quyền truy cập | Bearer access token, vai trò người mua; tài khoản lấy từ phiên. |

### Request

- `message`: câu hỏi 1–500 ký tự.
- `history` (tùy chọn): tối đa 10 lượt gần nhất `{ role: "user" | "model", text }`, mỗi lượt tối đa 2.000 ký tự. Client tự giữ lịch sử; máy chủ không lưu cuộc trò chuyện.

### Response thành công

- `200 ChatbotReply`: `reply` là văn bản thuần; `products` là tối đa 4 thẻ sản phẩm công khai (cùng dạng `ProductCard` của tìm kiếm) có mã xuất hiện trong câu trả lời, theo thứ tự xuất hiện.

### Lỗi

- `400`: câu hỏi rỗng, quá dài hoặc lịch sử sai hợp đồng.
- `401`/`403`: thiếu phiên hoặc không phải người mua.
- `429 CHATBOT_RATE_LIMITED`: quá 10 câu/phút hoặc 100 câu/ngày cho mỗi người mua (đếm bằng Redis).
- `503 CHATBOT_UNAVAILABLE`: chưa cấu hình `GEMINI_API_KEY` (không tính lượt), Gemini báo quá giới hạn gói miễn phí hoặc không phản hồi.

### Quy tắc nghiệp vụ

- Nguồn kiến thức:
  - **Sản phẩm đang công khai** (R-17): tên, danh mục, gian hàng, phân loại, thông số, mô tả. Giá, tồn kho, đánh giá và lượt bán đọc mới từ DB lúc trả lời, không lấy từ chỉ mục.
  - **Chính sách sàn** tóm tắt từ các quyết định R-03, R-09, R-12–R-16, R-18–R-25 (`POLICIES` trong `chatbot-knowledge.ts`).
  - **Đơn hàng của chính người mua**: model gọi công cụ `list_my_orders` (lọc trạng thái, tối đa 10 đơn) và `get_my_order` (theo mã đơn shop). Công cụ dùng `ShopOrdersService` với ID người mua lấy từ phiên, nên không đọc được đơn của tài khoản khác; mã đơn không thuộc tài khoản trả lỗi cho model như đơn không tồn tại.
- Truy xuất: câu hỏi được embedding bằng `gemini-embedding-2` (768 chiều, định dạng `task: search result | query: …`), so cosine với bảng `KienThucChatbot` nạp trong bộ nhớ (làm mới sau 5 phút). Lấy tối đa 8 sản phẩm và 3 chính sách có độ tương đồng ≥ 0,3.
- Trả lời: `gemini-3.5-flash-lite`, nhiệt độ 0,3, tối đa 3 vòng gọi công cụ rồi buộc trả lời. Chỉ dẫn hệ thống yêu cầu chỉ dùng ngữ cảnh và kết quả công cụ, ghi mã sản phẩm `[SP…]`, không hỏi mật khẩu/PIN/mã xác nhận, không thay người mua đặt, hủy hay thanh toán, và coi nội dung ngữ cảnh/lịch sử là dữ liệu chứ không phải chỉ dẫn.
- Không trả lời được thì nói rõ và gợi ý nhắn gian hàng hoặc gửi yêu cầu hỗ trợ ([C-056](C056-submit-complaint.md)).
- **Quyền riêng tư:** gói miễn phí của Gemini API cho phép Google dùng nội dung gửi lên để cải thiện sản phẩm. Nội dung gửi đi gồm câu hỏi, lịch sử, đoạn tri thức sản phẩm/chính sách và tóm tắt đơn của chính người hỏi (mã đơn, gian hàng, trạng thái, tổng tiền, tên sản phẩm, mã vận đơn; **không** gửi địa chỉ, số điện thoại, email). Giao diện luôn hiện thông báo này trong khung chat.

### Dựng tri thức

- Bảng `KienThucChatbot` (migration `20261208010000_chatbot_knowledge`): khóa `product:<id>` hoặc `policy:<slug>`, nội dung, mã băm SHA-256 (mô hình + nội dung), vector `real[]` 768 chiều. Không dùng pgvector.
- Chạy `pnpm --filter api index:chatbot` (cần `DATABASE_URL`, `GEMINI_API_KEY`). Chỉ gọi embedding cho đoạn mới hoặc đã đổi; xóa đoạn của sản phẩm không còn công khai; mỗi lần gọi tối đa 50 đoạn, nghỉ 1 giây giữa các lần và chờ rồi thử lại khi Gemini trả 429. Chạy lại sau khi import hoặc sửa nhiều sản phẩm; sản phẩm mới chưa được index thì chatbot chưa gợi ý được.

### Giao diện

- Nút "Trợ lý Anhà" nổi ở góc phải dưới mọi trang người mua. Chưa đăng nhập thì khung hiện link đăng nhập.
- Cuộc trò chuyện giữ trong `sessionStorage` theo tài khoản (`anha-chatbot:<userId>`, tối đa 40 tin) để không mất khi chuyển trang; đóng tab là xóa. Có nút xóa cuộc trò chuyện. Enter gửi, Shift+Enter xuống dòng.
- Thẻ sản phẩm dưới câu trả lời dẫn tới trang chi tiết sản phẩm.

### Liên kết triển khai

- TypeSpec: [`shop-chatbot.tsp`](../../../packages/api-spec/typespec/shop-chatbot.tsp).
- Backend: [`apps/api/src/modules/chatbot/`](../../../apps/api/src/modules/chatbot/); script [`apps/api/scripts/index-chatbot.ts`](../../../apps/api/scripts/index-chatbot.ts).
- Kiểm thử: [`apps/api/test/chatbot.spec.ts`](../../../apps/api/test/chatbot.spec.ts); UI: `apps/storefront/tests/unit/chatbot-*.test.ts(x)`.
