import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopSupport;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Media = Furniture.Shop.OrderCommon.EvidenceUrl;

@doc("ID hồ sơ dùng chung với Admin (R-05): complaint:id, report:id hoặc dispute:orderId:storeId; mỗi thành phần là bigint dương.")
@pattern("^(complaint:[1-9][0-9]{0,18}|report:[1-9][0-9]{0,18}|dispute:[1-9][0-9]{0,18}:[1-9][0-9]{0,18})$")
scalar CaseId extends string;

@doc("Cursor gồm thời điểm tạo hồ sơ UTC và CaseId, ngăn bằng |; trang kế tiếp lấy hồ sơ cũ hơn.")
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z\\|(complaint|report|dispute):[0-9:]{1,40}$")
scalar CaseCursor extends string;

@doc("Mã hồ sơ công khai cho URL trình duyệt: báo cáo dùng mã báo cáo (BC…), tranh chấp dùng mã tranh chấp (TC…); khiếu nại dùng <mã đơn>-<n> với mã đơn shop (DS…) khi khiếu nại nhắm một đơn shop, ngược lại mã đơn chính (DH…), hoặc KN khi khiếu nại không gắn đơn, và n là thứ tự (từ 1) của khiếu nại trong các khiếu nại của cùng người mua cho cùng đơn đó theo thời điểm gửi rồi ID. Tra cứu không phân biệt hoa thường.")
@pattern("^[A-Za-z0-9]{1,20}(-[1-9][0-9]{0,3})?$")
scalar CaseCode extends string;

@minLength(1) @maxLength(2000) @pattern("\\S") scalar CaseText extends string;

@doc("Báo cáo vi phạm chỉ nhắm vào sản phẩm; không có báo cáo gian hàng (R-23).")
model ReportInput {
  @doc("Sản phẩm bị báo cáo; phải đang công khai.") productId: Id;
  reason: "HangGia" | "HangCam" | "MoTaSai" | "Khac";
  description: CaseText;
  @doc("URL ảnh/video làm bằng chứng; tối đa 6 URL cho cả hồ sơ (R-19). Tải file qua POST /api/v1/uploads/signature (purpose evidence).") @maxItems(6) evidenceUrls?: Media[];
}

model ComplaintInput {
  @doc("Đơn chính thuộc người mua.") orderId: Id;
  @doc("Đơn shop cụ thể trong đơn chính nếu khiếu nại chỉ liên quan một gian hàng.") storeId?: Id;
  content: CaseText;
  @doc("URL ảnh/video làm bằng chứng; tối đa 6 URL cho cả hồ sơ (R-19). Tải file qua POST /api/v1/uploads/signature (purpose evidence).") @maxItems(6) evidenceUrls?: Media[];
}

@doc("Cần ít nhất một trong note hoặc evidenceUrls không rỗng; thiếu cả hai trả 400.")
model EvidenceInput {
  note?: CaseText;
  @doc("URL ảnh/video bổ sung. Tổng URL của cả hồ sơ (mọi lần gửi của mọi bên, gồm bằng chứng yêu cầu hoàn/từ chối của shop với tranh chấp) không vượt 6 (R-19); vượt trả 409 EVIDENCE_LIMIT_EXCEEDED. Tải file qua POST /api/v1/uploads/signature (purpose evidence).") @maxItems(6) evidenceUrls?: Media[];
}

model EvidenceEntry {
  @doc("Bên gửi; NhanVien chỉ xuất hiện với ghi chú yêu cầu bổ sung công khai.") submittedBy: "NguoiMua" | "CuaHang" | "NhanVien";
  note: string | null;
  urls: string[];
  submittedAt: utcDateTime;
}

@doc("Mục lịch sử được phép hiển thị cho bên tham gia; không gồm ID nhân viên, ghi chú nội bộ hoặc dữ liệu của bên khác ngoài phạm vi R-05.")
model ParticipantHistoryItem {
  action: "Tao" | "BoSung" | "YeuCauBoSung" | "PhanCong" | "KetLuan" | "Dong";
  @doc("Ghi chú công khai cho bên tham gia; null khi không có.") note: string | null;
  createdAt: utcDateTime;
}

model CaseSubject {
  orderId: Id | null;
  @doc("Mã hiển thị đơn shop hoặc đơn chính.") orderCode: string | null;
  storeId: Id | null;
  @doc("Mã gian hàng công khai (CH…); null khi hồ sơ không gắn gian hàng.") storeCode: string | null;
  storeName: string | null;
  productId: Id | null;
  @doc("Mã sản phẩm công khai (SP…); null khi hồ sơ không gắn sản phẩm.") productCode: string | null;
  productName: string | null;
}

model SupportCaseSummary {
  caseId: CaseId;
  @doc("Mã hồ sơ công khai dùng trên URL trình duyệt; xem CaseCode.") caseCode: string;
  kind: "complaint" | "report" | "dispute";
  @doc("ChoXuLy: còn mở; DaXuLy: đã kết luận và khóa bổ sung. Cùng miền với Admin A-029.") status: "ChoXuLy" | "DaXuLy";
  subject: CaseSubject;
  createdAt: utcDateTime;
  closedAt: utcDateTime | null;
}

model SupportCaseDetail extends SupportCaseSummary {
  @doc("Lý do báo cáo; null với khiếu nại và tranh chấp.") reportReason: "HangGia" | "HangCam" | "MoTaSai" | "Khac" | null;
  @doc("Nội dung ban đầu: mô tả báo cáo, nội dung khiếu nại hoặc lý do hoàn hàng của tranh chấp.") content: string;
  @doc("true khi người gọi còn được bổ sung (hồ sơ ChoXuLy).") canAddEvidence: boolean;
  evidence: EvidenceEntry[];
  @doc("Kết quả công khai theo loại: complaint ChapNhan/TuChoi, report ViPham/KhongViPham, dispute NguoiMuaThang/NguoiBanThang; null khi chưa kết luận.")
  outcome: "ChapNhan" | "TuChoi" | "ViPham" | "KhongViPham" | "NguoiMuaThang" | "NguoiBanThang" | null;
  @doc("Lý do kết luận công khai; null khi chưa kết luận.") resolutionReason: string | null;
  history: ParticipantHistoryItem[];
}

model CaseListQuery {
  @query cursor?: CaseCursor;
  @query @minValue(1) @maxValue(50) limit?: int32 = 20;
  @query kind?: "complaint" | "report" | "dispute";
  @query status?: "ChoXuLy" | "DaXuLy";
}

model SupportCasePage {
  items: SupportCaseSummary[];
  nextCursor: CaseCursor | null;
  @doc("Tổng số hồ sơ sau khi áp bộ lọc.") total: int32;
}

model CaseCreated { @statusCode statusCode: 201; @body body: SupportCaseDetail; }
model EvidenceCreated { @statusCode statusCode: 201; @body body: EvidenceEntry; }

alias Errors = Account.Failure<400> | Account.PrivateErrors;

@useAuth(BearerAuth)
interface ShopSupportSubmissions {
  @doc("C-055 người mua báo cáo sản phẩm vi phạm; không có báo cáo gian hàng (R-23), người bán không báo cáo. Đã có báo cáo ChoXuLy của cùng người mua cho cùng sản phẩm trả 409. Sản phẩm không công khai trả 404.")
  @post @route("/api/v1/reports") createReport(@body body: ReportInput): CaseCreated | Account.Failure<409> | Errors;
  @doc("C-056 người mua gửi khiếu nại về đơn hàng của chính mình tới sàn; không thay thế yêu cầu hoàn hàng C-042. Đơn hoặc đơn shop không thuộc người mua trả 404.")
  @post @route("/api/v1/complaints") createComplaint(@body body: ComplaintInput): CaseCreated | Errors;
}

@route("/api/v1/support/cases")
@useAuth(BearerAuth)
interface ShopSupportCases {
  @doc("C-058 liệt kê báo cáo, khiếu nại và tranh chấp hoàn hàng mà người mua là bên gửi; tạo mới nhất trước, cùng thời điểm theo CaseId giảm dần.")
  @get listSupportCases(...CaseListQuery): SupportCasePage | Errors;
  @doc("C-058 chi tiết hồ sơ theo mã hồ sơ công khai (CaseCode) cho URL trình duyệt. Mã không tồn tại hoặc hồ sơ không do người mua gửi trả 404.")
  @get @route("/by-code/{caseCode}") getSupportCaseByCode(@path caseCode: CaseCode): SupportCaseDetail | Errors;
  @doc("C-058 xem chi tiết, bằng chứng, lịch sử công khai và kết quả của hồ sơ thuộc người mua. Hồ sơ của người khác trả 404.")
  @get @route("/{caseId}") getSupportCase(@path caseId: CaseId): SupportCaseDetail | Errors;
  @doc("C-057 bổ sung ghi chú hoặc URL bằng chứng khi hồ sơ còn ChoXuLy (gồm khi sàn yêu cầu bổ sung). Hồ sơ đã kết luận, kể cả đóng đồng thời, trả 409; tổng URL của hồ sơ vượt 6 trả 409 EVIDENCE_LIMIT_EXCEEDED (R-19).")
  @post @route("/{caseId}/evidence") addCaseEvidence(@path caseId: CaseId, @body body: EvidenceInput): EvidenceCreated | Account.Failure<409> | Errors;
}
