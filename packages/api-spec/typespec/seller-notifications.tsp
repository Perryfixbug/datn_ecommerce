import "@typespec/http";
import "./shop-notifications.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerNotifications;
alias Account = Furniture.Shop.BuyerAccount;
alias Notice = Furniture.Shop.ShopNotifications;
alias Id = Account.AddressId;

model SellerNotificationQuery {
  ...Notice.NotificationQuery;
  @query @doc("Chỉ lấy thông báo gắn với gian hàng này; gian hàng không thuộc người bán trả 404.") storeId?: Id;
}

model SellerNotificationItem extends Notice.NotificationItem {
  @doc("Gian hàng liên quan; null với thông báo cấp tài khoản.") storeId: Id | null;
}

model SellerNotificationDetail extends SellerNotificationItem {
  target: Notice.NotificationTarget | null;
}

model SellerNotificationPage {
  items: SellerNotificationItem[];
  nextCursor: Notice.NotificationCursor | null;
  @doc("Tổng số thông báo chưa đọc của tài khoản người bán, không phụ thuộc bộ lọc.") unreadCount: int32;
}

alias Errors = Account.Failure<400> | Account.PrivateErrors;

@route("/api/v1/seller/notifications")
@useAuth(BearerAuth)
interface SellerNotifications {
  @doc("S-038 liệt kê thông báo của tài khoản người bán đang đăng nhập, gồm mọi gian hàng sở hữu; mới nhất trước, cùng thời điểm theo ID giảm dần.")
  @get listSellerNotifications(...SellerNotificationQuery): SellerNotificationPage | Errors;
  @doc("S-039 đọc chi tiết thông báo của chính người bán; GET không đổi trạng thái đọc (R-06). Thông báo của tài khoản khác trả 404.")
  @get @route("/{notificationId}") getSellerNotification(@path notificationId: Notice.NotificationId): SellerNotificationDetail | Errors;
  @doc("S-039 đánh dấu một thông báo của chính người bán là đã đọc; gọi lặp trả cùng kết quả.")
  @post @route("/{notificationId}/read") markSellerNotificationRead(@path notificationId: Notice.NotificationId): SellerNotificationDetail | Errors;
  @doc("S-040 đánh dấu mọi thông báo chưa đọc của tài khoản người bán có sentAt không muộn hơn thời điểm bắt đầu xử lý.")
  @post @route("/read-all") markAllSellerNotificationsRead(): Notice.MarkAllResult | Account.PrivateErrors;
}
