import "@typespec/http";
import "./shop-support.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerSupport;
alias Account = Furniture.Shop.BuyerAccount;
alias Support = Furniture.Shop.ShopSupport;
alias Id = Account.AddressId;

// Người bán chỉ xem hồ sơ tranh chấp hoàn hàng của gian hàng mình, dùng DisputeId chung (dispute:orderId:storeId). Không có báo cáo hoặc khiếu nại phía người bán.
alias DisputeCaseId = Furniture.Shop.OrderCommon.DisputeId;

model SellerCaseQuery {
  @query cursor?: Support.CaseCursor;
  @query @minValue(1) @maxValue(50) limit?: int32 = 20;
  @query status?: "ChoXuLy" | "DaXuLy";
}

model SellerDisputeSummary {
  caseId: DisputeCaseId;
  status: "ChoXuLy" | "DaXuLy";
  @doc("Đơn shop, sản phẩm và tên người mua trong phạm vi gian hàng; không trả liên hệ của người mua.") subject: Support.CaseSubject;
  buyerName: string;
  @doc("Thời điểm mở tranh chấp khi shop từ chối hoàn S-031 (R-24).") createdAt: utcDateTime;
  closedAt: utcDateTime | null;
}

model SellerDisputeDetail extends SellerDisputeSummary {
  @doc("Lý do hoàn hàng người mua đã gửi.") returnReason: string;
  @doc("true khi tranh chấp còn ChoXuLy.") canAddEvidence: boolean;
  @doc("Bằng chứng của cả người mua và gian hàng trong hồ sơ, gồm bằng chứng từ chối ban đầu của shop.") evidence: Support.EvidenceEntry[];
  outcome: "NguoiMuaThang" | "NguoiBanThang" | null;
  resolutionReason: string | null;
  history: Support.ParticipantHistoryItem[];
}

model SellerDisputePage {
  items: SellerDisputeSummary[];
  nextCursor: Support.CaseCursor | null;
  @doc("Tổng số hồ sơ sau khi áp bộ lọc.") total: int32;
}

alias Errors = Account.Failure<400> | Account.PrivateErrors;

@route("/api/v1/seller/stores/{storeId}/cases")
@useAuth(BearerAuth)
interface SellerSupportCases {
  @doc("S-044 liệt kê tranh chấp hoàn hàng của gian hàng thuộc người bán đang đăng nhập; mở mới nhất trước, cùng thời điểm theo caseId giảm dần. Gian hàng không thuộc người bán trả 404.")
  @get listSellerCases(@path storeId: Id, ...SellerCaseQuery): SellerDisputePage | Errors;
  @doc("S-044 xem chi tiết, bằng chứng hai bên, lịch sử công khai và phán quyết A-033 của tranh chấp thuộc gian hàng. caseId của gian hàng khác trả 404.")
  @get @route("/{caseId}") getSellerCase(@path storeId: Id, @path caseId: DisputeCaseId): SellerDisputeDetail | Errors;
  @doc("S-043 gian hàng bổ sung ghi chú hoặc URL bằng chứng khi tranh chấp còn ChoXuLy (gồm khi sàn yêu cầu bổ sung). Tranh chấp đã phán quyết, kể cả đóng đồng thời, trả 409; tổng URL của hồ sơ (gồm bằng chứng yêu cầu hoàn và từ chối của shop) vượt 6 trả 409 EVIDENCE_LIMIT_EXCEEDED (R-19).")
  @post @route("/{caseId}/evidence") addSellerCaseEvidence(@path storeId: Id, @path caseId: DisputeCaseId, @body body: Support.EvidenceInput): Support.EvidenceCreated | Account.Failure<409> | Errors;
}
