import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminReturnDisputes;

@doc("ID tranh chấp dùng cùng định dạng với hồ sơ: dispute:orderId:storeId; mỗi ID là bigint dương PostgreSQL.")
@pattern("^dispute:[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$")
scalar DisputeId extends string;

model Decision {
  outcome: "NguoiMuaThang" | "NguoiBanThang";
  @minLength(1) @maxLength(1000) @pattern("\\S") reason: string;
}

model DecisionResult {
  disputeId: DisputeId;
  status: "DaPhanQuyet";
  outcome: "NguoiMuaThang" | "NguoiBanThang";
  reason: string;
  handlerId: string;
  decidedAt: utcDateTime;
  @doc("Trạng thái phiếu hoàn sau phán quyết: ChoGuiTra khi NguoiMuaThang (người mua có 7 ngày gửi hàng trả), TuChoi khi NguoiBanThang.")
  returnStatus: "ChoGuiTra" | "TuChoi";
  @doc("Trạng thái đơn shop sau phán quyết: giữ DangHoanHang khi NguoiMuaThang; DaNhan và giải ngân cho shop khi NguoiBanThang.")
  storeOrderStatus: "DangHoanHang" | "DaNhan";
  @doc("Hạn người mua gửi hàng trả = decidedAt + 7 ngày khi NguoiMuaThang; null khi NguoiBanThang.")
  buyerShipDeadlineAt: utcDateTime | null;
}

model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;

interface ReturnDisputes {
  @doc("Chỉ QuanTriVien/NhanVienVanHanh phân xử tranh chấp đang chờ xử lý (phiếu DangTranhChap, R-24). Phân xử trước, gửi hàng sau: NguoiMuaThang → phiếu ChoGuiTra, người mua có 7 ngày gửi hàng trả, hoàn toàn bộ vào Ví Anhà khi shop xác nhận đã nhận hàng; NguoiBanThang → phiếu TuChoi, đơn shop DaNhan và giải ngân. Không hoàn một phần (R-04). Cập nhật tranh chấp, phiếu, đơn, lịch sử và thông báo hai bên trong một giao dịch.")
  @post @route("/{disputeId}/decision") decideReturnDispute(@path disputeId: DisputeId, @body body: Decision): DecisionResult | Failures;
}
