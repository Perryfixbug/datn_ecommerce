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
}

model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;

interface ReturnDisputes {
  @doc("Chỉ QuanTriVien/NhanVienVanHanh phân xử tranh chấp đang chờ xử lý. Ghi lịch sử và thông báo hai bên; không hoàn tiền hay đổi trạng thái hoàn hàng/đơn hàng.")
  @post @route("/{disputeId}/decision") decideReturnDispute(@path disputeId: DisputeId, @body body: Decision): DecisionResult | Failures;
}
