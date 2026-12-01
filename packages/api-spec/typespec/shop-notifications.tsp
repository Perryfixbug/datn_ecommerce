import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopNotifications;
alias Account = Furniture.Shop.BuyerAccount;

@pattern("^[1-9][0-9]{0,18}$")
@doc("ID thông báo bigint dương PostgreSQL, trả dưới dạng chuỗi.")
scalar NotificationId extends string;

@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z\\|[1-9][0-9]{0,18}$")
@doc("Cursor gồm thời gian gửi UTC và ID, ngăn bằng |; trang kế tiếp lấy bản ghi cũ hơn. Cùng định dạng Admin A-042.")
scalar NotificationCursor extends string;

model NotificationQuery {
  @query cursor?: NotificationCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query @doc("Không truyền thì lấy tất cả; false chỉ lấy chưa đọc.") read?: boolean;
}

@doc("Đích điều hướng chỉ được trả khi backend đã xác minh người gọi còn quyền xem đối tượng; ngược lại trả null. id có định dạng theo kind: order dùng orderId:storeId, conversation dùng ConversationId, case dùng ID hồ sơ dạng complaint:id, report:id hoặc dispute:orderId:storeId, còn lại là bigint dạng chuỗi.")
model NotificationTarget {
  kind: "order" | "return" | "review" | "conversation" | "case" | "wallet" | "product" | "store";
  @maxLength(80) id: string;
  @doc("Mã công khai để dựng URL trình duyệt: product → mã sản phẩm, store và conversation → mã gian hàng, order/return/review → mã đơn shop, case → mã hồ sơ (CaseCode); null với wallet, khi không xác định được, và luôn null ở thông báo người bán.") code: string | null;
  @doc("Tên dùng làm slug URL: tên sản phẩm (product) hoặc tên gian hàng (store, conversation); null với loại khác và ở thông báo người bán.") name: string | null;
}

model NotificationItem {
  id: NotificationId;
  type: "DonHang" | "ThanhToan" | "HoanTien" | "TranhChap" | "TinNhan" | "HeThong";
  title: string;
  content: string;
  read: boolean;
  sentAt: utcDateTime;
}

model NotificationDetail extends NotificationItem {
  target: NotificationTarget | null;
}

model NotificationPage {
  items: NotificationItem[];
  nextCursor: NotificationCursor | null;
  @doc("Tổng số thông báo chưa đọc của tài khoản, không phụ thuộc bộ lọc.") unreadCount: int32;
}

model MarkAllResult {
  @doc("Số thông báo của chính tài khoản vừa đổi từ chưa đọc sang đã đọc; gọi lặp trả 0.") updatedCount: int32;
}

alias Errors = Account.Failure<400> | Account.PrivateErrors;

@route("/api/v1/notifications")
@useAuth(BearerAuth)
interface ShopNotifications {
  @doc("C-051 liệt kê thông báo của người mua đang đăng nhập; mới nhất trước, cùng thời điểm theo ID giảm dần.")
  @get listNotifications(...NotificationQuery): NotificationPage | Errors;
  @doc("C-052 đọc chi tiết thông báo của chính người mua; GET không đổi trạng thái đọc (R-06). Thông báo của tài khoản khác trả 404.")
  @get @route("/{notificationId}") getNotification(@path notificationId: NotificationId): NotificationDetail | Errors;
  @doc("C-052 đánh dấu một thông báo của chính người mua là đã đọc; gọi lặp trả cùng kết quả.")
  @post @route("/{notificationId}/read") markNotificationRead(@path notificationId: NotificationId): NotificationDetail | Errors;
  @doc("C-053 đánh dấu mọi thông báo chưa đọc của người mua có sentAt không muộn hơn thời điểm bắt đầu xử lý; thông báo đến đồng thời sau mốc này giữ chưa đọc.")
  @post @route("/read-all") markAllNotificationsRead(): MarkAllResult | Account.PrivateErrors;
}
