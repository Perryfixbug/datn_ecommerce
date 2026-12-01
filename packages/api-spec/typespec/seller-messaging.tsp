import "@typespec/http";
import "./shop-messaging.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerMessaging;
alias Account = Furniture.Shop.BuyerAccount;
alias Chat = Furniture.Shop.ShopMessaging;
alias Id = Account.AddressId;

model BuyerParty {
  @doc("Tên hiển thị của người mua; không trả email hoặc số điện thoại.") name: string;
  @doc("Ảnh đại diện của người mua; null khi chưa có.") avatarUrl: string | null;
}

model SellerConversation {
  conversationId: Chat.ConversationId;
  buyer: BuyerParty;
  lastMessage: Chat.MessagePreview | null;
  @doc("Số tin của người mua mà gian hàng chưa đọc.") unreadCount: int32;
}

model SellerConversationPage {
  items: SellerConversation[];
  nextCursor: Chat.ConversationCursor | null;
  @doc("Số hội thoại có tin chưa đọc của gian hàng, không phụ thuộc bộ lọc.") unreadConversationCount: int32;
  @doc("Tỷ lệ phản hồi R-02 của gian hàng, phần trăm nguyên 0–100 làm tròn đến 1%: số hội thoại có ít nhất một tin thật từ mỗi bên / số hội thoại có ít nhất một tin thật từ người mua × 100; bỏ tin tự động khỏi cả hai vế. null khi mẫu số bằng 0.")
  responseRate: int32 | null;
}

@doc("Trả lời tự động (R-23): chỉ kích hoạt khi người mua gửi tin; gửi tối đa một lần mỗi 24 giờ cho mỗi hội thoại, tính từ tin tự động gần nhất. Không có tùy chọn điều kiện kích hoạt khác.")
model AutoReplyInput {
  enabled: boolean;
  @doc("Bắt buộc khi enabled = true; được giữ lại khi tắt để bật lại không phải nhập lại.")
  @minLength(1) @maxLength(1000) @pattern("\\S") message?: string;
}

model AutoReply {
  storeId: Id;
  enabled: boolean;
  @doc("null khi chưa từng cấu hình.") message: string | null;
  @doc("null khi chưa từng cấu hình.") updatedAt: utcDateTime | null;
}

alias Errors = Account.Failure<400> | Account.PrivateErrors;

@route("/api/v1/seller/stores/{storeId}/conversations")
@useAuth(BearerAuth)
interface SellerConversations {
  @doc("S-034 liệt kê hội thoại của gian hàng thuộc người bán đang đăng nhập; tin cuối mới nhất trước, cùng thời điểm theo ConversationId giảm dần. Gian hàng không thuộc người bán trả 404. Người bán không chủ động mở hội thoại mới.")
  @get listSellerConversations(@path storeId: Id, ...Chat.ConversationQuery): SellerConversationPage | Errors;
  @doc("S-035 đọc tin nhắn của hội thoại thuộc gian hàng; GET không đổi trạng thái đọc. Hội thoại không thuộc gian hàng trả 404.")
  @get @route("/{conversationId}/messages") listSellerMessages(@path storeId: Id, @path conversationId: Chat.ConversationId, ...Chat.MessageQuery): Chat.MessagePage | Errors;
  @doc("S-035 đánh dấu mọi tin của người mua trong hội thoại là đã đọc.")
  @post @route("/{conversationId}/read") markSellerConversationRead(@path storeId: Id, @path conversationId: Chat.ConversationId): Chat.ReadResult | Errors;
  @doc("S-036 gửi tin văn bản thật (automatic = false) tới người mua. Gian hàng bị Admin khóa trả 409.")
  @post @route("/{conversationId}/messages") sendSellerMessage(@path storeId: Id, @path conversationId: Chat.ConversationId, @body body: Chat.SendMessageInput): Chat.MessageCreated | Account.Failure<409> | Errors;
}

@route("/api/v1/seller/stores/{storeId}/auto-reply")
@useAuth(BearerAuth)
interface SellerAutoReply {
  @doc("S-037 đọc cấu hình trả lời tự động của gian hàng; chưa cấu hình trả enabled = false, message = null.")
  @get getAutoReply(@path storeId: Id): AutoReply | Errors;
  @doc("S-037 thay toàn bộ cấu hình trả lời tự động của gian hàng; gọi lặp cùng dữ liệu cho cùng kết quả. enabled = true mà thiếu message trả 400. Tin tự động gửi khi người mua nhắn, tối đa một lần mỗi 24 giờ cho mỗi hội thoại (R-23).")
  @put setAutoReply(@path storeId: Id, @body body: AutoReplyInput): AutoReply | Errors;
}
