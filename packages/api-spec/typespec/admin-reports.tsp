import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminReports;
@doc("ID báo cáo dạng bigint dương PostgreSQL, tối đa 9223372036854775807.")
@pattern("^[1-9][0-9]{0,18}$")
scalar ReportId extends string;
model Resolution {
  outcome: "ViPham" | "KhongViPham";
  @doc("Chọn khóa sản phẩm được báo cáo (visibility Khoa) khi kết luận ViPham (R-08); bỏ qua khi KhongViPham.")
  lockProduct?: boolean;
  @minLength(1) @maxLength(1000) @pattern("\\S") reason: string;
}
model ReportResolution {
  reportId: ReportId;
  status: "DaKetLuan";
  outcome: "ViPham" | "KhongViPham";
  reason: string;
  handlerId: string;
  closedAt: utcDateTime;
}
model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;
interface Reports {
  @doc("Báo cáo chỉ nhắm sản phẩm, không có báo cáo gian hàng (R-23). Chỉ QuanTriVien/KiemDuyetVien được kết luận báo cáo sản phẩm. Có thể chọn khóa sản phẩm khi kết luận có vi phạm. Ghi lịch sử và thông báo nguyên tử; đã kết luận trả 409.")
  @post @route("/{reportId}/resolution") resolveAdminReport(@path reportId: ReportId, @body body: Resolution): ReportResolution | Failures;
}
