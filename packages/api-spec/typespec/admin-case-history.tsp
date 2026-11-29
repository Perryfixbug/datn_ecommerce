import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminCaseHistory;

@doc("Định danh hồ sơ complaint:id, report:id hoặc dispute:orderId:storeId; mỗi thành phần thuộc bigint dương PostgreSQL.")
@pattern("^(complaint:[1-9][0-9]{0,18}|report:[1-9][0-9]{0,18}|dispute:[1-9][0-9]{0,18}:[1-9][0-9]{0,18})$")
scalar CaseId extends string;

@doc("Con trỏ thời gian UTC ISO 8601 và ID lịch sử, phân tách bằng dấu |; không yêu cầu bản ghi con trỏ còn tồn tại.")
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z\\|[1-9][0-9]{0,18}$")
scalar HistoryCursor extends string;

model HistoryQuery {
  @query caseId: CaseId;
  @query cursor?: HistoryCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
}

model HistoryItem {
  historyId: string;
  actorId: string;
  action: string;
  reason: string | null;
  createdAt: utcDateTime;
}

model HistoryPage {
  items: HistoryItem[];
  nextCursor: HistoryCursor | null;
}

model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<500>;

interface CaseHistory {
  @doc("Chỉ đọc lịch sử xử lý của hồ sơ tồn tại; QuanTriVien, NhanVienVanHanh và KiemDuyetVien được phép xem.")
  @get listCaseHistory(...HistoryQuery): HistoryPage | Failures;
}
