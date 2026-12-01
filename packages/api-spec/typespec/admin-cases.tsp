import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminCases;
@doc("ID có tiền tố complaint:id, report:id hoặc dispute:orderId:storeId; các thành phần số thuộc bigint dương PostgreSQL.")
@pattern("^(complaint:[1-9][0-9]{0,18}|report:[1-9][0-9]{0,18}|dispute:[1-9][0-9]{0,18}:[1-9][0-9]{0,18})$")
scalar CaseId extends string;
model CaseQuery {
  @query cursor?: CaseId;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query kind?: "complaint" | "report" | "dispute";
  @query status?: "ChoXuLy" | "DaXuLy";
}
model CaseSummary {
  caseId: CaseId;
  kind: "complaint" | "report" | "dispute";
  status: "ChoXuLy" | "DaXuLy";
  requesterId: string;
  requesterName: string;
  orderId: string | null;
  storeId: string | null;
  productId: string | null;
  createdAt: utcDateTime;
  closedAt: utcDateTime | null;
  @doc("Số lần gửi bằng chứng trong BangChungHoSo của hồ sơ (mọi bên); không tính trường bằng chứng văn bản cũ.")
  evidenceCount: int32;
}
@doc("Một lần gửi bằng chứng trong BangChungHoSo (R-05, R-24). Admin xem toàn bộ bằng chứng của mọi bên.")
model CaseEvidence {
  evidenceId: string;
  @doc("Bên gửi: NguoiMua, CuaHang hoặc NhanVien (ghi chú/yêu cầu bổ sung của sàn).")
  submittedBy: "NguoiMua" | "CuaHang" | "NhanVien";
  @doc("ID tài khoản người gửi (NguoiDung).")
  submitterId: string;
  @doc("Nguồn: TaoHoSo (kèm lúc tạo hồ sơ hoặc yêu cầu hoàn), TuChoi (kèm lời từ chối hoàn của shop), BoSung (bổ sung sau).")
  source: "TaoHoSo" | "TuChoi" | "BoSung";
  note: string | null;
  @doc("URL ảnh/video nguyên trạng; backend không tải hay diễn giải. Tổng URL của cả hồ sơ không vượt 6.")
  urls: string[];
  submittedAt: utcDateTime;
}
@doc("Lời từ chối hoàn của shop đã mở tranh chấp (R-24).")
model CaseReturnRefusal {
  reason: string;
  @doc("URL bằng chứng shop gửi kèm lời từ chối (BangChungHoSo nguồn TuChoi); có thể rỗng.")
  evidenceUrls: string[];
  refusedAt: utcDateTime;
}
@doc("Phiếu hoàn hàng gắn với tranh chấp (HoanHang, R-19, R-24).")
model CaseReturnRequest {
  returnCode: string | null;
  status: "ChoNguoiBan" | "ChoGuiTra" | "DangGuiTra" | "DangTranhChap" | "HoanTat" | "TuChoi" | "DaHuy";
  reason: string;
  description: string | null;
  @doc("URL bằng chứng người mua gửi kèm yêu cầu (BangChungHoSo nguồn TaoHoSo); dữ liệu cũ chỉ có ở trường evidence văn bản nên có thể rỗng.")
  evidenceUrls: string[];
  @doc("Bên chịu phí gửi trả do người mua khai; chỉ ghi nhận, không có số tiền. null với dữ liệu cũ.")
  returnShippingFeeBearer: "NguoiBan" | "NguoiMua" | null;
  requestedAt: utcDateTime;
  @doc("Hạn shop phản hồi: requestedAt + 3 ngày.")
  sellerResponseDeadlineAt: utcDateTime;
  respondedAt: utcDateTime | null;
  @doc("Hạn người mua gửi hàng trả (7 ngày từ khi được chấp nhận hoặc người mua thắng tranh chấp); null khi chưa tới bước gửi trả.")
  buyerShipDeadlineAt: utcDateTime | null;
  refusal: CaseReturnRefusal | null;
}
model CaseHistory {
  historyId: string;
  actorId: string;
  action: string;
  reason: string | null;
  createdAt: utcDateTime;
}
model CaseDetail extends CaseSummary {
  content: string;
  @doc("Bằng chứng văn bản cũ (cột bangChung), giữ để tương thích; không tự tải hoặc diễn giải URL. Dữ liệu mới nằm ở evidenceEntries.")
  evidence: string | null;
  @doc("Các lần gửi bằng chứng của mọi bên từ BangChungHoSo, tăng dần theo thời gian/ID.")
  evidenceEntries: CaseEvidence[];
  @doc("Phiếu hoàn hàng và lời từ chối của shop; chỉ có với kind dispute, null với complaint/report.")
  returnRequest: CaseReturnRequest | null;
  outcome: string | null;
  reason: string | null;
  handlerId: string | null;
  history: CaseHistory[];
}
model Resolution {
  outcome: "ChapNhan" | "TuChoi";
  @minLength(1) @maxLength(1000) @pattern("\\S") reason: string;
}
model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;
interface Cases {
  @get listAdminCases(...CaseQuery): Common.ListResponse<CaseSummary> | Failures;
  @get @route("/{caseId}") getAdminCase(@path caseId: CaseId): CaseDetail | Failures;
  @post @route("/{caseId}/resolution") resolveAdminCase(@path caseId: CaseId, @body body: Resolution): CaseDetail | Failures;
}
