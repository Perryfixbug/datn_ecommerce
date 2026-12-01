import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminNotifications;

@pattern("^[1-9][0-9]{0,18}$")
@doc("ID thông báo bigint dương PostgreSQL, trả dưới dạng chuỗi.")
scalar NotificationId extends string;

@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z\\|[1-9][0-9]{0,18}$")
@doc("Cursor gồm thời gian UTC và ID, ngăn bằng |; trang kế tiếp lấy bản ghi cũ hơn.")
scalar NotificationCursor extends string;

model ListQuery {
  @query cursor?: NotificationCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query @doc("Không truyền thì lấy tất cả.") read?: boolean;
}

@doc("Đích điều hướng đã biết của thông báo nhân viên. store: hồ sơ cửa hàng chờ duyệt, client mở trang duyệt cửa hàng theo id; quyền xem vẫn do API đích kiểm tra.")
model NotificationTarget {
  kind: "store";
  @pattern("^[1-9][0-9]{0,18}$") id: string;
}

model NotificationItem {
  id: NotificationId;
  type: string;
  title: string;
  content: string;
  read: boolean;
  sentAt: utcDateTime;
  @doc("Định danh liên quan chưa được xác nhận quyền truy cập; client không tự mở đích.") relatedObject: string | null;
  @doc("Đích điều hướng khi thông báo gắn loại đối tượng client hỗ trợ; null với thông báo khác.") target: NotificationTarget | null;
}

model NotificationPage {
  items: NotificationItem[];
  nextCursor: NotificationCursor | null;
  unreadCount: int32;
}

model MarkAllResult {
  @doc("Số thông báo của chính nhân viên vừa đổi từ chưa đọc sang đã đọc.") updatedCount: int32;
}

model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<500>;

interface Notifications {
  @doc("A-042 chỉ liệt kê thông báo của tài khoản nhân viên đang đăng nhập; mới nhất trước, cùng thời điểm theo ID giảm dần.")
  @get listNotifications(...ListQuery): NotificationPage | Failures;
  @doc("A-043 mở thông báo thuộc chính nhân viên và đánh dấu đã đọc; thông báo người khác trả 404. Không mở đối tượng liên quan.")
  @get @route("/{notificationId}") getNotification(@path notificationId: NotificationId): NotificationItem | Failures;
  @doc("A-044 chỉ đánh dấu tất cả thông báo chưa đọc của chính nhân viên; gọi lại không đổi dữ liệu.")
  @post @route("/read-all") markAllRead(): MarkAllResult | Failures;
}
