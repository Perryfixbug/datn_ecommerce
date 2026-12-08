import type { KnowledgeChunk } from "./chatbot-knowledge.js"

type Policy = {
  key: string
  title: string
  text: string
  /** Chỉ mục đã duyệt mới được nạp vào chatbot. */
  reviewed: boolean
}

/**
 * Quy định sàn cho chatbot C-054. 12 mục đầu tóm tắt từ các quyết định R-03,
 * R-09, R-12–R-16, R-18–R-27 trong docs/api/shop-seller-alignment.md; các mục
 * reviewed: false là nháp chờ duyệt. Sửa nội dung rồi chạy lại
 * `pnpm index:chatbot` để chatbot cập nhật (mục không đổi được bỏ qua).
 */
export const PLATFORM_POLICIES: Policy[] = [
  {
    key: "dat-hang",
    title: "Đặt hàng và giỏ hàng",
    text: "Một lần thanh toán tạo một đơn chính và một đơn con cho mỗi gian hàng; phí giao, voucher và ghi chú tính riêng từng gian hàng. Báo giá có hiệu lực 15 phút; nếu giá hoặc tồn kho thay đổi trước khi xác nhận, hệ thống trả báo giá mới để người mua xác nhận lại. Thêm cùng sản phẩm vào giỏ sẽ cộng dồn số lượng.",
    reviewed: true,
  },
  {
    key: "thanh-toan",
    title: "Phương thức thanh toán",
    text: "Sàn hỗ trợ thanh toán khi nhận hàng (COD), VNPay và Ví Anhà. Ví Anhà chỉ dùng được khi ví đang hoạt động, đã đặt mã PIN và số dư đủ trả toàn bộ đơn; khi đặt hàng phải nhập mã PIN. Nếu chưa có PIN hoặc thiếu số dư, đặt PIN ở trang Ví hoặc chọn COD/VNPay. Đơn VNPay phải thanh toán trong 15 phút; thất bại hoặc hết hạn thì đơn bị hủy, tồn kho được trả lại và sản phẩm quay về giỏ. Người mua có thể nạp tiền vào ví bằng VNPay, không cần mã PIN.",
    reviewed: true,
  },
  {
    key: "voucher",
    title: "Voucher",
    text: "Voucher do từng gian hàng phát hành, mỗi đơn của một gian hàng dùng tối đa một voucher. Voucher giảm theo số tiền hoặc phần trăm (có mức giảm tối đa), có đơn tối thiểu, thời gian hiệu lực, tổng số lượt và mỗi người dùng một lượt. Voucher áp trên tiền hàng, không trừ phí giao. Hiện chưa có voucher của sàn.",
    reviewed: true,
  },
  {
    key: "huy-don",
    title: "Hủy đơn",
    text: "Người mua tự hủy đơn của một gian hàng khi đơn còn ở trạng thái Chờ xác nhận; sau khi gian hàng xác nhận thì không tự hủy được. Gian hàng chỉ từ chối đơn ở Chờ xác nhận và phải ghi lý do. Khi gian hàng tạm đóng hoặc bị khóa, đơn Chờ xác nhận và Đang chuẩn bị bị hủy và hoàn tiền. Tiền đã thu của đơn bị hủy được hoàn vào Ví Anhà.",
    reviewed: true,
  },
  {
    key: "giao-hang",
    title: "Giao hàng và nhận hàng",
    text: "Gian hàng chuẩn bị rồi chuyển đơn sang Đang giao (có thể kèm mã vận đơn). Khi hàng đến, đơn chuyển Đã giao; người mua bấm Đã nhận để hoàn tất. Nếu không bấm, đơn tự chuyển Đã nhận sau 7 ngày kể từ Đã giao. Phí giao tính theo cân nặng và kích thước kiện hàng của từng gian hàng.",
    reviewed: true,
  },
  {
    key: "hoan-hang",
    title: "Trả hàng và hoàn tiền",
    text: "Người mua chỉ yêu cầu trả hàng khi đơn đang ở Đã giao và chưa bấm Đã nhận, trong vòng 7 ngày; bấm Đã nhận thì mất quyền trả hàng. Yêu cầu gồm lý do, mô tả và tối đa 6 ảnh/video bằng chứng. Gian hàng có 3 ngày để chấp nhận hoặc từ chối; quá hạn thì tự chấp nhận. Nếu gian hàng từ chối, sàn mở tranh chấp và nhân viên sàn phân xử theo bằng chứng. Khi được chấp nhận hoặc thắng tranh chấp, người mua gửi hàng về trong 7 ngày; gian hàng xác nhận đã nhận hàng trả thì toàn bộ tiền được hoàn vào Ví Anhà.",
    reviewed: true,
  },
  {
    key: "hoan-tien",
    title: "Hoàn tiền vào Ví Anhà",
    text: "Mọi khoản hoàn tiền (COD đã thu, VNPay, ví) đều được hoàn vào Ví Anhà của người mua, không hoàn về thẻ hay tài khoản ngân hàng gốc. Người mua dùng số dư ví để thanh toán đơn sau.",
    reviewed: true,
  },
  {
    key: "vi-anha",
    title: "Ví Anhà",
    text: "Ví Anhà giữ tiền hoàn và tiền nạp của người mua. Ví có mã PIN 6 chữ số để xác nhận giao dịch; quên PIN thì khôi phục bằng mã gửi qua email. Ví bị khóa thì không nạp và không thanh toán được.",
    reviewed: true,
  },
  {
    key: "danh-gia",
    title: "Đánh giá sản phẩm và gian hàng",
    text: "Chỉ người mua của đơn đã hoàn thành mới đánh giá được, trong 30 ngày. Mỗi sản phẩm (theo phân loại đã mua) trong đơn được đánh giá một lần từ 1 đến 5 sao, kèm nội dung và ảnh; đơn còn được đánh giá gian hàng một lần. Đánh giá công bố ngay, không sửa được; gian hàng phản hồi một lần.",
    reviewed: true,
  },
  {
    key: "khieu-nai",
    title: "Khiếu nại và báo cáo",
    text: "Người mua gửi khiếu nại tới sàn kèm đơn liên quan, nội dung và bằng chứng, và có thể bổ sung thông tin khi hồ sơ còn mở. Người mua có thể báo cáo sản phẩm vi phạm; không có báo cáo gian hàng. Lịch sử và kết quả xem ở mục Hỗ trợ trong tài khoản.",
    reviewed: true,
  },
  {
    key: "lien-he",
    title: "Liên hệ gian hàng",
    text: "Người mua nhắn tin trực tiếp cho gian hàng từ trang sản phẩm hoặc trang gian hàng. Gian hàng có thể bật trả lời tự động. Câu hỏi riêng về sản phẩm (hàng đặt riêng, thời gian giao cụ thể) nên hỏi gian hàng.",
    reviewed: true,
  },
  {
    key: "tim-kiem",
    title: "Tìm kiếm và lọc sản phẩm",
    text: "Trang tìm kiếm lọc theo danh mục phòng và loại sản phẩm, khoảng giá, tỉnh/thành của gian hàng và tình trạng còn hàng; mặc định ẩn sản phẩm hết hàng. Mỗi trang kết quả có 20 sản phẩm.",
    reviewed: true,
  },

  // Các mục dưới đây là NHÁP soạn từ đặc tả và hợp đồng API (reviewed: false):
  // chưa được nạp vào chatbot. Duyệt nội dung, đổi thành true rồi chạy lại
  // `pnpm index:chatbot`.
  {
    key: "tai-khoan",
    title: "Tài khoản người mua",
    text: "Đăng ký tài khoản người mua bằng email, số điện thoại Việt Nam 10 chữ số bắt đầu bằng 0 và mật khẩu từ 8 đến 128 ký tự. Quên mật khẩu thì nhận mã OTP 6 chữ số qua email để đặt lại. Trong hồ sơ có thể sửa họ tên, ngày sinh, giới tính và ảnh đại diện; email và số điện thoại chưa đổi được trực tuyến. Sàn có thể khóa tài khoản vi phạm kèm lý do; tài khoản bị khóa không đăng nhập được.",
    reviewed: false,
  },
  {
    key: "quyen-rieng-tu",
    title: "Bảo vệ thông tin cá nhân",
    text: "Mật khẩu được mã hóa, nhân viên sàn không xem được. Mỗi người mua chỉ xem được đơn hàng, địa chỉ và ví của chính mình; trợ lý Anhà cũng chỉ tra cứu đơn của tài khoản đang đăng nhập. Số tài khoản ngân hàng khi rút tiền chỉ lưu 4 số cuối. Trợ lý dùng Gemini API gói miễn phí nên Google có thể dùng nội dung trò chuyện; không nhập mật khẩu, mã PIN hay số thẻ vào khung chat.",
    reviewed: false,
  },
  {
    key: "hang-vi-pham",
    title: "Sản phẩm vi phạm và báo cáo",
    text: "Sàn không cho phép bán hàng giả, hàng cấm hoặc sản phẩm mô tả sai sự thật. Sản phẩm đăng bán không qua duyệt trước; người mua phát hiện vi phạm thì bấm Báo cáo ở trang sản phẩm và chọn lý do Hàng giả, Hàng cấm, Mô tả sai hoặc Khác. Nhân viên sàn xem xét, nếu kết luận vi phạm có thể khóa sản phẩm. Sàn không nhận báo cáo gian hàng; vấn đề với đơn hàng thì gửi khiếu nại.",
    reviewed: false,
  },
  {
    key: "phi-giao-hang",
    title: "Phí giao hàng",
    text: "Phí giao hàng do Giao Hàng Nhanh (GHN) tính cho từng gian hàng, dựa trên quãng đường từ địa chỉ cửa hàng tới địa chỉ nhận và khối lượng, kích thước sản phẩm. Đơn mua từ nhiều gian hàng có phí giao riêng cho mỗi gian hàng. Voucher chỉ giảm tiền hàng, không trừ phí giao. Đổi địa chỉ nhận ở bước thanh toán thì phí giao và tổng tiền được tính lại.",
    reviewed: false,
  },
  {
    key: "rut-tien",
    title: "Rút tiền từ Ví Anhà",
    text: "Người mua rút số dư ví về tài khoản ngân hàng: mỗi lần tối thiểu 10.000đ, không vượt quá số dư khả dụng và phải xác nhận bằng mã PIN ví. Thông tin tài khoản nhận tiền nhập lại mỗi lần rút; lịch sử ví ghi giao dịch Rút.",
    reviewed: false,
  },
  {
    key: "mo-gian-hang",
    title: "Mở gian hàng trên Anhà",
    text: "Muốn bán hàng, đăng ký tài khoản người bán ở Kênh người bán (tách biệt với tài khoản người mua), rồi đăng ký cửa hàng gồm thông tin cửa hàng và hồ sơ chủ (loại thuế, mã số thuế, số và ảnh hai mặt CCCD). Sàn duyệt hồ sơ trước khi cửa hàng được xác minh; bị từ chối thì sửa và gửi lại. Một người bán có thể có nhiều cửa hàng.",
    reviewed: false,
  },
]

/** Quy định đã duyệt, được nạp vào chatbot. */
export const POLICIES = PLATFORM_POLICIES.filter((policy) => policy.reviewed)

export function policyChunks(): KnowledgeChunk[] {
  return POLICIES.map((policy) => ({
    key: "policy:" + policy.key,
    kind: "ChinhSach",
    productId: null,
    title: policy.title,
    text: policy.text,
  }))
}
