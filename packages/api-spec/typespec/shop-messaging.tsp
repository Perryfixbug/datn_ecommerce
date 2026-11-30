import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopMessaging;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;

@doc("ID hội thoại dạng buyerId:storeId; mỗi cặp người mua và gian hàng chỉ có một hội thoại. Mỗi thành phần là bigint dương.")
@pattern("^[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$")
scalar ConversationId extends string;

@doc("Cursor gồm thời điểm tin cuối UTC và ConversationId, ngăn bằng |; trang kế tiếp lấy hội thoại cũ hơn.")
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z\\|[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$")
scalar ConversationCursor extends string;

@doc("Nội dung tin nhắn văn bản; chưa hỗ trợ tệp đính kèm vì chưa có API upload.")
@minLength(1) @maxLength(2000) @pattern("\\S") scalar MessageContent extends string;

model ConversationQuery {
  @query cursor?: ConversationCursor;
  @query @minValue(1) @maxValue(50) limit?: int32 = 20;
  @query @doc("true chỉ lấy hội thoại còn tin chưa đọc của người gọi.") unread?: boolean;
}

model MessagePreview {
  content: string;
  sender: "NguoiMua" | "CuaHang";
  sentAt: utcDateTime;
}

model StoreParty {
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…) dùng trên URL trình duyệt.") code: string;
  name: string;
  imageUrl: string | null;
}

model BuyerConversation {
  conversationId: ConversationId;
  store: StoreParty;
  @doc("null khi hội thoại vừa mở và chưa có tin.") lastMessage: MessagePreview | null;
  @doc("Số tin từ gian hàng mà người mua chưa đọc.") unreadCount: int32;
}

model BuyerConversationPage {
  items: BuyerConversation[];
  nextCursor: ConversationCursor | null;
  @doc("Số hội thoại có tin chưa đọc của người gọi, không phụ thuộc bộ lọc.") unreadConversationCount: int32;
}

model Message {
  messageId: Id;
  sender: "NguoiMua" | "CuaHang";
  content: string;
  @doc("true với tin trả lời tự động của gian hàng (S-037); không tính vào tỷ lệ phản hồi R-02.") automatic: boolean;
  @doc("Bên nhận đã đọc tin này hay chưa.") read: boolean;
  sentAt: utcDateTime;
}

model MessageQuery {
  @query @doc("messageId của tin cũ nhất trang trước; trang kế tiếp lấy tin có ID nhỏ hơn.") cursor?: Id;
  @query @minValue(1) @maxValue(100) limit?: int32 = 30;
}

model MessagePage {
  @doc("Mới nhất trước, theo messageId giảm dần.") items: Message[];
  nextCursor: Id | null;
}

model SendMessageInput { content: MessageContent; }
model MessageCreated { @statusCode statusCode: 201; @body body: Message; }

model ReadResult {
  @doc("Số tin của bên kia vừa đổi từ chưa đọc sang đã đọc; gọi lặp trả 0.") updatedCount: int32;
}

@doc("Mở hội thoại từ trang cửa hàng (storeId) hoặc trang sản phẩm (productId). Truyền đúng một trong hai trường; truyền cả hai hoặc không trường nào trả 400.")
model ContactInput {
  storeId?: Id;
  productId?: Id;
}

model ProductContext {
  productId: Id;
  name: string;
  imageUrl: string | null;
  @doc("Giá thấp nhất trong các biến thể đang bán, VND số nguyên dạng chuỗi.") price: Common.VndAmount;
}

model OpenedConversation {
  conversation: BuyerConversation;
  @doc("Ngữ cảnh sản phẩm khi mở từ trang sản phẩm (C-050), để client hiển thị trong khung soạn tin; không tự gửi tin và không lưu vào hội thoại. null khi mở từ trang cửa hàng.") product: ProductContext | null;
}
model ConversationReused { @statusCode statusCode: 200; @body body: OpenedConversation; }
model ConversationCreated { @statusCode statusCode: 201; @body body: OpenedConversation; }

alias Errors = Account.Failure<400> | Account.PrivateErrors;

@route("/api/v1/conversations")
@useAuth(BearerAuth)
interface ShopConversations {
  @doc("C-046 liệt kê hội thoại của người mua đang đăng nhập; tin cuối mới nhất trước, cùng thời điểm theo ConversationId giảm dần.")
  @get listConversations(...ConversationQuery): BuyerConversationPage | Errors;
  @doc("C-049/C-050 mở hoặc dùng lại hội thoại với gian hàng; gian hàng suy ra từ productId khi mở từ trang sản phẩm. Hội thoại đã có trả 200, tạo mới trả 201; gọi lặp không tạo trùng. Gian hàng hoặc sản phẩm không công khai trả 404.")
  @post openConversation(@body body: ContactInput): ConversationReused | ConversationCreated | Errors;
  @doc("C-047 đọc tin nhắn của hội thoại thuộc người mua; GET không đổi trạng thái đọc. Hội thoại của người khác trả 404.")
  @get @route("/{conversationId}/messages") listMessages(@path conversationId: ConversationId, ...MessageQuery): MessagePage | Errors;
  @doc("C-047 đánh dấu mọi tin của gian hàng trong hội thoại là đã đọc.")
  @post @route("/{conversationId}/read") markConversationRead(@path conversationId: ConversationId): ReadResult | Errors;
  @doc("C-048 gửi tin văn bản tới gian hàng. Gian hàng bị khóa hoặc không còn hoạt động trả 409. Nếu gian hàng bật trả lời tự động (S-037), hệ thống gửi một tin automatic = true sau tin của người mua, tối đa một lần mỗi 24 giờ cho mỗi hội thoại (R-23).")
  @post @route("/{conversationId}/messages") sendMessage(@path conversationId: ConversationId, @body body: SendMessageInput): MessageCreated | Account.Failure<409> | Errors;
}
