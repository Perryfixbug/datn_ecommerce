// Bộ câu hỏi đánh giá truy xuất của chatbot C-054. Mỗi câu ghi đáp án đúng:
// - policy: khóa quy định (một trong các khóa là đúng);
// - product: cụm từ (bỏ dấu) phải có trong tên hoặc danh mục của sản phẩm tìm
//   được; vì dữ liệu sản phẩm khác nhau giữa môi trường, câu nào không có sản
//   phẩm khớp trong DB sẽ được bỏ qua khi chấm.
// Câu có `history` là câu hỏi nối tiếp, dùng để đo bước viết lại câu truy vấn.
import type { ChatTurn } from "../src/modules/chatbot/chatbot-retrieval.js"

export type EvalCase = {
  id: string
  question: string
  history?: ChatTurn[]
  expect: { policy: string[] } | { product: string[] }
}

const policy = (...keys: string[]) => ({
  policy: keys.map((key) => `policy:${key}`),
})
const product = (...phrases: string[]) => ({ product: phrases })

export const EVAL_SET: EvalCase[] = [
  // Quy định sàn: hỏi trực tiếp và diễn đạt khác với văn bản quy định.
  {
    id: "cs-01",
    question: "Bao lâu thì tôi còn được trả hàng?",
    expect: policy("hoan-hang"),
  },
  {
    id: "cs-02",
    question: "Tiền hoàn về đâu, có về thẻ ngân hàng không?",
    expect: policy("hoan-tien"),
  },
  {
    id: "cs-03",
    question: "Đơn shop đã xác nhận rồi còn hủy được không?",
    expect: policy("huy-don"),
  },
  {
    id: "cs-04",
    question: "Sàn cho thanh toán bằng những cách nào?",
    expect: policy("thanh-toan"),
  },
  {
    id: "cs-05",
    question: "Sao mình không chọn được ví Anhà lúc đặt hàng?",
    expect: policy("thanh-toan", "vi-anha"),
  },
  {
    id: "cs-06",
    question: "Quên mã PIN ví thì làm sao?",
    expect: policy("vi-anha"),
  },
  {
    id: "cs-07",
    question: "Một đơn được dùng mấy mã giảm giá?",
    expect: policy("voucher"),
  },
  {
    id: "cs-08",
    question: "Nếu mình quên bấm đã nhận hàng thì đơn có tự hoàn tất không?",
    expect: policy("giao-hang"),
  },
  {
    id: "cs-09",
    question: "Khi nào thì được viết nhận xét cho sản phẩm đã mua?",
    expect: policy("danh-gia"),
  },
  {
    id: "cs-10",
    question: "Muốn tố cáo sản phẩm bán hàng giả thì làm thế nào?",
    expect: policy("khieu-nai"),
  },
  {
    id: "cs-11",
    question: "Làm sao hỏi shop về hàng đặt làm theo kích thước riêng?",
    expect: policy("lien-he"),
  },
  {
    id: "cs-12",
    question: "Có lọc sản phẩm theo khoảng giá được không?",
    expect: policy("tim-kiem"),
  },
  {
    id: "cs-13",
    question: "Mua đồ của 3 shop cùng lúc thì có mấy đơn hàng?",
    expect: policy("dat-hang"),
  },
  {
    id: "cs-14",
    question: "Thanh toán VNPay quá 15 phút chưa xong thì sao?",
    expect: policy("thanh-toan"),
  },

  // Sản phẩm: gọi đúng tên, diễn đạt theo nhu cầu và từ khóa cụ thể.
  {
    id: "sp-01",
    question: "Có sofa góc chữ L cho phòng khách rộng không?",
    expect: product("sofa"),
  },
  {
    id: "sp-02",
    question: "Tìm bàn ăn cho gia đình 6 người",
    expect: product("ban an"),
  },
  {
    id: "sp-03",
    question: "Ghế ngồi ăn cơm bằng gỗ",
    expect: product("ghe an"),
  },
  {
    id: "sp-04",
    question: "Kệ để sách cho góc làm việc",
    expect: product("ke sach"),
  },
  {
    id: "sp-05",
    question: "Chỗ ngồi thư giãn đọc sách có chỗ gác chân",
    expect: product("ghe thu gian", "ghe banh"),
  },
  {
    id: "sp-06",
    question: "Bàn nhỏ đặt cạnh sofa để cốc nước",
    expect: product("ban phu", "ban goc", "ban tra"),
  },
  {
    id: "sp-07",
    question: "Tủ thấp để đặt tivi trong phòng khách",
    expect: product("ke tivi", "tu tivi", "tu thap"),
  },
  {
    id: "sp-08",
    question: "Thảm trải sàn phòng khách",
    expect: product("tham"),
  },
  {
    id: "sp-09",
    question: "Đèn đứng chiếu sáng góc phòng",
    expect: product("den"),
  },
  {
    id: "sp-10",
    question: "Tủ nhỏ để cạnh giường ngủ",
    expect: product("tu dau giuong"),
  },
  { id: "sp-11", question: "Ghế đôn bọc nhung", expect: product("ghe don") },
  { id: "sp-12", question: "Bàn trà gỗ sồi", expect: product("ban tra") },
  { id: "sp-13", question: "Giường ngủ đôi", expect: product("giuong") },
  {
    id: "sp-14",
    question: "Bàn làm việc tại nhà",
    expect: product("ban lam viec"),
  },
  { id: "sp-15", question: "sofa vải linen", expect: product("sofa") },

  // Câu hỏi nối tiếp: chỉ đọc câu cuối thì thiếu đối tượng.
  {
    id: "nt-01",
    history: [
      { role: "user", text: "Mình muốn tìm sofa cho phòng khách" },
      { role: "model", text: "Bạn có thể tham khảo vài mẫu sofa vải ba chỗ." },
    ],
    question: "Còn loại bọc da không?",
    expect: product("sofa"),
  },
  {
    id: "nt-02",
    history: [
      { role: "user", text: "Tư vấn giúp mình bàn ăn gỗ" },
      { role: "model", text: "Có bàn ăn tròn mặt gỗ cho 4–6 người." },
    ],
    question: "Ghế đi kèm thì sao?",
    expect: product("ghe an"),
  },
  {
    id: "nt-03",
    history: [
      { role: "user", text: "Mình định mua kệ sách" },
      { role: "model", text: "Có kệ năm tầng khung sắt mặt gỗ thông." },
    ],
    question: "Có loại nào rẻ hơn không?",
    expect: product("ke sach"),
  },
  {
    id: "nt-04",
    history: [
      { role: "user", text: "Ghế mình nhận bị nứt chân" },
      { role: "model", text: "Rất tiếc về sự cố này." },
    ],
    question: "Vậy mình có được đổi trả không, trong bao lâu?",
    expect: policy("hoan-hang"),
  },
]
