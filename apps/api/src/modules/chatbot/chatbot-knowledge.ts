import { createHash } from "node:crypto"

// Tri thức tĩnh và hàm thuần cho chatbot C-054 (RAG): dựng văn bản đoạn tri thức,
// định dạng embedding của gemini-embedding-2 và so khớp cosine.

export const EMBEDDING_MODEL = "gemini-embedding-2"
export const CHAT_MODEL = "gemini-3.5-flash-lite"
export const EMBEDDING_DIMENSIONS = 768

export type KnowledgeKind = "SanPham" | "ChinhSach"

export type KnowledgeChunk = {
  key: string
  kind: KnowledgeKind
  productId: bigint | null
  title: string
  text: string
}

/**
 * Chính sách sàn tóm tắt từ các quyết định R-03, R-09, R-12–R-16, R-18–R-26 trong
 * docs/api/shop-seller-alignment.md. Sửa quyết định thì sửa ở đây rồi chạy lại
 * `pnpm index:chatbot`.
 */
export const POLICIES: { key: string; title: string; text: string }[] = [
  {
    key: "dat-hang",
    title: "Đặt hàng và giỏ hàng",
    text: "Một lần thanh toán tạo một đơn chính và một đơn con cho mỗi gian hàng; phí giao, voucher và ghi chú tính riêng từng gian hàng. Báo giá có hiệu lực 15 phút; nếu giá hoặc tồn kho thay đổi trước khi xác nhận, hệ thống trả báo giá mới để người mua xác nhận lại. Thêm cùng sản phẩm vào giỏ sẽ cộng dồn số lượng.",
  },
  {
    key: "thanh-toan",
    title: "Phương thức thanh toán",
    text: "Sàn hỗ trợ thanh toán khi nhận hàng (COD), VNPay và Ví Anhà. Ví Anhà chỉ dùng khi số dư đủ trả toàn bộ đơn; nếu thiếu, chọn COD hoặc VNPay. Đơn VNPay phải thanh toán trong 15 phút; thất bại hoặc hết hạn thì đơn bị hủy, tồn kho được trả lại và sản phẩm quay về giỏ. Người mua có thể nạp tiền vào ví bằng VNPay.",
  },
  {
    key: "voucher",
    title: "Voucher",
    text: "Voucher do từng gian hàng phát hành, mỗi đơn của một gian hàng dùng tối đa một voucher. Voucher giảm theo số tiền hoặc phần trăm (có mức giảm tối đa), có đơn tối thiểu, thời gian hiệu lực, tổng số lượt và mỗi người dùng một lượt. Voucher áp trên tiền hàng, không trừ phí giao. Hiện chưa có voucher của sàn.",
  },
  {
    key: "huy-don",
    title: "Hủy đơn",
    text: "Người mua tự hủy đơn của một gian hàng khi đơn còn ở trạng thái Chờ xác nhận; sau khi gian hàng xác nhận thì không tự hủy được. Gian hàng chỉ từ chối đơn ở Chờ xác nhận và phải ghi lý do. Khi gian hàng tạm đóng hoặc bị khóa, đơn Chờ xác nhận và Đang chuẩn bị bị hủy và hoàn tiền. Tiền đã thu của đơn bị hủy được hoàn vào Ví Anhà.",
  },
  {
    key: "giao-hang",
    title: "Giao hàng và nhận hàng",
    text: "Gian hàng chuẩn bị rồi chuyển đơn sang Đang giao (có thể kèm mã vận đơn). Khi hàng đến, đơn chuyển Đã giao; người mua bấm Đã nhận để hoàn tất. Nếu không bấm, đơn tự chuyển Đã nhận sau 7 ngày kể từ Đã giao. Phí giao tính theo cân nặng và kích thước kiện hàng của từng gian hàng.",
  },
  {
    key: "hoan-hang",
    title: "Trả hàng và hoàn tiền",
    text: "Người mua chỉ yêu cầu trả hàng khi đơn đang ở Đã giao và chưa bấm Đã nhận, trong vòng 7 ngày; bấm Đã nhận thì mất quyền trả hàng. Yêu cầu gồm lý do, mô tả và tối đa 6 ảnh/video bằng chứng. Gian hàng có 3 ngày để chấp nhận hoặc từ chối; quá hạn thì tự chấp nhận. Nếu gian hàng từ chối, sàn mở tranh chấp và nhân viên sàn phân xử theo bằng chứng. Khi được chấp nhận hoặc thắng tranh chấp, người mua gửi hàng về trong 7 ngày; gian hàng xác nhận đã nhận hàng trả thì toàn bộ tiền được hoàn vào Ví Anhà.",
  },
  {
    key: "hoan-tien",
    title: "Hoàn tiền vào Ví Anhà",
    text: "Mọi khoản hoàn tiền (COD đã thu, VNPay, ví) đều được hoàn vào Ví Anhà của người mua, không hoàn về thẻ hay tài khoản ngân hàng gốc. Người mua dùng số dư ví để thanh toán đơn sau.",
  },
  {
    key: "vi-anha",
    title: "Ví Anhà",
    text: "Ví Anhà giữ tiền hoàn và tiền nạp của người mua. Ví có mã PIN 6 chữ số để xác nhận giao dịch; quên PIN thì khôi phục bằng mã gửi qua email. Ví bị khóa thì không nạp và không thanh toán được.",
  },
  {
    key: "danh-gia",
    title: "Đánh giá sản phẩm và gian hàng",
    text: "Chỉ người mua của đơn đã hoàn thành mới đánh giá được, trong 30 ngày. Mỗi sản phẩm (theo phân loại đã mua) trong đơn được đánh giá một lần từ 1 đến 5 sao, kèm nội dung và ảnh; đơn còn được đánh giá gian hàng một lần. Đánh giá công bố ngay, không sửa được; gian hàng phản hồi một lần.",
  },
  {
    key: "khieu-nai",
    title: "Khiếu nại và báo cáo",
    text: "Người mua gửi khiếu nại tới sàn kèm đơn liên quan, nội dung và bằng chứng, và có thể bổ sung thông tin khi hồ sơ còn mở. Người mua có thể báo cáo sản phẩm vi phạm; không có báo cáo gian hàng. Lịch sử và kết quả xem ở mục Hỗ trợ trong tài khoản.",
  },
  {
    key: "lien-he",
    title: "Liên hệ gian hàng",
    text: "Người mua nhắn tin trực tiếp cho gian hàng từ trang sản phẩm hoặc trang gian hàng. Gian hàng có thể bật trả lời tự động. Câu hỏi riêng về sản phẩm (hàng đặt riêng, thời gian giao cụ thể) nên hỏi gian hàng.",
  },
  {
    key: "tim-kiem",
    title: "Tìm kiếm và lọc sản phẩm",
    text: "Trang tìm kiếm lọc theo danh mục phòng và loại sản phẩm, khoảng giá, tỉnh/thành của gian hàng và tình trạng còn hàng; mặc định ẩn sản phẩm hết hàng. Mỗi trang kết quả có 20 sản phẩm.",
  },
]

export function policyChunks(): KnowledgeChunk[] {
  return POLICIES.map((policy) => ({
    key: "policy:" + policy.key,
    kind: "ChinhSach",
    productId: null,
    title: policy.title,
    text: policy.text,
  }))
}

export type ProductSource = {
  idSanPham: bigint
  tenSanPham: string
  moTa: string | null
  phanLoai: string | null
  details: unknown
  categoryPath: string[]
  storeName: string
  province: string
  variants: string[]
}

const clip = (value: string, max: number) =>
  value.length <= max ? value : value.slice(0, max - 1).trimEnd() + "…"

const squash = (value: string) => value.replace(/\s+/g, " ").trim()

/** Thông số kỹ thuật dạng {specifications: [{name, value}]} trong cột details. */
function specifications(details: unknown) {
  if (!details || typeof details !== "object") return []
  const specs = (details as { specifications?: unknown }).specifications
  if (!Array.isArray(specs)) return []
  return specs.flatMap((spec) => {
    if (!spec || typeof spec !== "object") return []
    const { name, value } = spec as { name?: unknown; value?: unknown }
    return typeof name === "string" && typeof value === "string"
      ? [`${squash(name)}: ${squash(value)}`]
      : []
  })
}

/**
 * Đoạn tri thức của một sản phẩm. Không đưa giá và tồn kho vào (thay đổi thường
 * xuyên): lúc trả lời, API đọc giá và tồn mới nhất từ DB.
 */
export function productChunk(source: ProductSource): KnowledgeChunk {
  const lines = [
    source.categoryPath.length
      ? "Danh mục: " + source.categoryPath.join(" > ")
      : "",
    source.phanLoai ? "Phân loại: " + squash(source.phanLoai) : "",
    `Gian hàng: ${source.storeName} (${source.province})`,
    source.variants.length
      ? "Lựa chọn: " + clip(source.variants.map(squash).join("; "), 300)
      : "",
    specifications(source.details).length
      ? "Thông số: " + clip(specifications(source.details).join("; "), 400)
      : "",
    source.moTa ? "Mô tả: " + clip(squash(source.moTa), 700) : "",
  ]
  return {
    key: "product:" + source.idSanPham.toString(),
    kind: "SanPham",
    productId: source.idSanPham,
    title: squash(source.tenSanPham),
    text: lines.filter(Boolean).join("\n"),
  }
}

/** Định dạng tài liệu của gemini-embedding-2 (thay cho taskType). */
export function documentInput(chunk: Pick<KnowledgeChunk, "title" | "text">) {
  return `title: ${chunk.title} | text: ${chunk.text}`
}

/** Định dạng câu truy vấn tìm kiếm của gemini-embedding-2. */
export function queryInput(question: string) {
  return `task: search result | query: ${question}`
}

export function chunkHash(chunk: Pick<KnowledgeChunk, "title" | "text">) {
  return createHash("sha256")
    .update(EMBEDDING_MODEL + "\n" + documentInput(chunk))
    .digest("hex")
}

/** Chuẩn hóa độ dài 1 (vector bị cắt còn 768 chiều không còn chuẩn hóa sẵn). */
export function normalize(vector: number[]) {
  const length = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0))
  return length > 0 ? vector.map((x) => x / length) : vector
}

/** Tích vô hướng của hai vector đã chuẩn hóa = độ tương đồng cosine. */
export function similarity(a: ArrayLike<number>, b: ArrayLike<number>) {
  let sum = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) sum += a[i]! * b[i]!
  return sum
}
