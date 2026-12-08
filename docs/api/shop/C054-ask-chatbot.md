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
  - **Quy định sàn** trong `PLATFORM_POLICIES` ([chatbot-policies.ts](../../../apps/api/src/modules/chatbot/chatbot-policies.ts)): 12 mục đã duyệt tóm tắt từ R-03, R-09, R-12–R-16, R-18–R-27 và các mục nháp (`reviewed: false`: tài khoản, thông tin cá nhân, sản phẩm vi phạm, phí giao hàng, rút tiền, mở gian hàng). Chỉ mục `reviewed: true` được nạp; sửa nội dung rồi chạy lại `pnpm index:chatbot`.
  - **Đơn hàng của chính người mua**: model gọi công cụ `list_my_orders` (lọc trạng thái, tối đa 10 đơn) và `get_my_order` (theo mã đơn shop). Công cụ dùng `ShopOrdersService` với ID người mua lấy từ phiên, nên không đọc được đơn của tài khoản khác; mã đơn không thuộc tài khoản trả lỗi cho model như đơn không tồn tại.
- Truy xuất (lai, [chatbot-retrieval.ts](../../../apps/api/src/modules/chatbot/chatbot-retrieval.ts)):
  - **Viết lại câu tìm kiếm:** khi có lịch sử, model viết lại câu hỏi thành câu tìm kiếm độc lập (tối đa 6 lượt gần nhất, nhiệt độ 0, tối đa 120 token), ví dụ "cái nào rẻ hơn" sau câu về sofa thành "sofa giá rẻ". Model lỗi hoặc trả rỗng thì ghép câu người mua hỏi trước với câu hiện tại. Câu đầu tiên không gọi thêm model.
  - **Vector:** câu tìm kiếm được embedding bằng `multilingual-e5-small` chạy ngay trong tiến trình API ([local-embedder.ts](../../../apps/api/src/modules/chatbot/local-embedder.ts)): bản ONNX lượng tử hóa q8 của `Xenova/multilingual-e5-small`, cố định commit và kiểm tra SHA-256, 384 chiều, tiền tố `query: ` / `passage: `. Chạy bằng `onnxruntime-web` (WebAssembly) vì image API dùng Alpine mà `onnxruntime-node` cần glibc. Lần đầu tải model khoảng 118 MB từ Hugging Face vào thư mục tạm; production nạp sẵn khi khởi động. Không gọi API ngoài, không giới hạn lượt. So cosine với bảng `KienThucChatbot` nạp trong bộ nhớ (làm mới sau 5 phút); chỉ giữ độ tương đồng ≥ 0,75 (cosine của E5 dồn trong khoảng 0,7–0,9). Vector khác số chiều (model cũ) bị bỏ qua tới khi index lại.
  - **Từ khóa:** BM25 (k1 1,2; b 0,75) trên âm tiết đã bỏ dấu và cặp âm tiết liền nhau, bỏ hư từ; bắt được mã, tên riêng và cụm như "ghe an" mà vector dễ lẫn.
  - **Gộp:** Reciprocal Rank Fusion (k = 60) trên 50 ứng viên đầu mỗi cách, rồi lấy tối đa 8 sản phẩm và 3 quy định.
  - **Embedding lỗi** (ví dụ chưa tải được model): không trả 503 mà chỉ xếp theo từ khóa; model chat và `search_products` vẫn hoạt động.
- Công cụ `search_products`: khi người mua nêu điều kiện cụ thể (danh mục, khoảng giá, còn hàng, sắp xếp), model gọi công cụ này thay vì chỉ dựa vào ngữ cảnh. Công cụ dùng `ShopCatalogService.listProducts` (cùng tìm kiếm công khai C-012): `query`, `category` (tên danh mục, so khớp bỏ dấu với bảng danh mục, cache 5 phút), `minPrice`/`maxPrice` (đảo nếu ngược), `inStockOnly` (mặc định chỉ còn hàng), `sort` (liên quan/mới/giá/bán chạy/đánh giá), `limit` 1–8. Sản phẩm công cụ trả về cũng được dùng làm thẻ sản phẩm.
- Trả lời: `gemini-3.5-flash-lite`, nhiệt độ 0,3, tối đa 3 vòng gọi công cụ rồi buộc trả lời. Chỉ dẫn hệ thống yêu cầu chỉ dùng ngữ cảnh và kết quả công cụ, ghi mã sản phẩm `[SP…]`, không hỏi mật khẩu/PIN/mã xác nhận, không thay người mua đặt, hủy hay thanh toán, và coi nội dung ngữ cảnh/lịch sử là dữ liệu chứ không phải chỉ dẫn.
- Gemini quá tải tạm thời (HTTP 500/502/503/504) thì gửi lại tối đa 2 lần, chờ 1 rồi 2 giây; lỗi 429 (hết hạn mức) không gửi lại. Mỗi lần gọi giới hạn 15 giây; widget chờ tối đa 90 giây.
- Phạm vi: chỉ hỗ trợ mua sắm trên Anhà (sản phẩm, tư vấn nội thất, mua hàng, đơn hàng, thanh toán, giao hàng, đổi trả, tài khoản, bán hàng). Câu hỏi ngoài lề (bài tập, code, tin tức, chính trị, sức khỏe, tài chính…) bị từ chối lịch sự trong một câu và gợi ý hỏi về sản phẩm hoặc đơn hàng. Quy tắc nằm trong chỉ dẫn hệ thống, không tốn thêm lượt gọi Gemini.
- Không trả lời được thì nói rõ và gợi ý nhắn gian hàng hoặc gửi yêu cầu hỗ trợ ([C-056](C056-submit-complaint.md)).
- **Quyền riêng tư:** gói miễn phí của Gemini API cho phép Google dùng nội dung gửi lên để cải thiện sản phẩm. Nội dung gửi đi gồm câu hỏi, lịch sử, các đoạn tri thức sản phẩm/chính sách đưa vào ngữ cảnh của câu đó và tóm tắt đơn của chính người hỏi (mã đơn, gian hàng, trạng thái, tổng tiền, tên sản phẩm, mã vận đơn; **không** gửi địa chỉ, số điện thoại, email). Giao diện luôn hiện thông báo này trong khung chat.

### Dựng tri thức

- Bảng `KienThucChatbot` (migration `20261208010000_chatbot_knowledge`): khóa `product:<id>` hoặc `policy:<slug>`, nội dung, mã băm SHA-256 (mô hình + nội dung), vector `real[]` 384 chiều. Không dùng pgvector.
- Chạy `pnpm --filter api index:chatbot` (chỉ cần `DATABASE_URL`; embedding chạy tại chỗ, không gửi dữ liệu sản phẩm ra ngoài). Chỉ embedding đoạn mới hoặc đã đổi; mã băm gồm tên model nên đổi model là embedding lại toàn bộ; xóa đoạn của sản phẩm không còn công khai; ghi DB theo lô 32 đoạn. Khoảng 1.100 đoạn mất cỡ 5 phút trên EC2 2 vCPU. Chạy lại sau khi import hoặc sửa nhiều sản phẩm; sản phẩm mới chưa được index thì chatbot chưa gợi ý được.

### Đánh giá truy xuất

- Bộ câu hỏi [chatbot-eval-set.ts](../../../apps/api/scripts/chatbot-eval-set.ts): 14 câu về quy định (đáp án là khóa quy định), 15 câu tìm sản phẩm (đáp án là cụm từ bỏ dấu trong tên hoặc danh mục) và 4 câu nối tiếp có lịch sử.
- Chạy `pnpm --filter api eval:chatbot` (cần `DATABASE_URL` và đã index; `--rewrite` cần thêm `GEMINI_API_KEY`). Script so ba cách xếp hạng vector, từ khóa, lai và in Hit@1, Hit@3, Hit@k (k = 8 sản phẩm, 3 quy định), MRR theo nhóm câu. Câu nối tiếp được chấm với câu gốc và câu ghép câu trước; thêm `--rewrite` để chấm cả câu do model viết lại (mỗi câu 1 lượt gọi, nghỉ 4 giây). `--out <file>` lưu chi tiết từng câu. Câu không có đáp án trong dữ liệu hiện có được bỏ qua và liệt kê. Script chỉ đo bước truy xuất, không chấm câu trả lời.

### Giao diện

- Nút "Trợ lý Anhà" nổi ở góc phải dưới mọi trang người mua. Chưa đăng nhập thì khung hiện link đăng nhập.
- Cuộc trò chuyện giữ trong `sessionStorage` theo tài khoản (`anha-chatbot:<userId>`, tối đa 40 tin) để không mất khi chuyển trang; đóng tab là xóa. Có nút xóa cuộc trò chuyện. Enter gửi, Shift+Enter xuống dòng.
- Thẻ sản phẩm dưới câu trả lời dẫn tới trang chi tiết sản phẩm.

### Liên kết triển khai

- TypeSpec: [`shop-chatbot.tsp`](../../../packages/api-spec/typespec/shop-chatbot.tsp).
- Backend: [`apps/api/src/modules/chatbot/`](../../../apps/api/src/modules/chatbot/); script [`index-chatbot.ts`](../../../apps/api/scripts/index-chatbot.ts), [`eval-chatbot.ts`](../../../apps/api/scripts/eval-chatbot.ts).
- Kiểm thử: [`apps/api/test/chatbot.spec.ts`](../../../apps/api/test/chatbot.spec.ts); UI: `apps/storefront/tests/unit/chatbot-*.test.ts(x)`.
