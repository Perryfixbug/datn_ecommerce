import "@typespec/http";
import "./buyer-account.tsp";
import "./shop-catalog.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopChatbot;
alias Account = Furniture.Shop.BuyerAccount;

@doc("Một lượt trước đó trong cuộc trò chuyện; client tự giữ lịch sử, máy chủ không lưu.")
model ChatTurn {
  @doc("user: người mua hỏi; model: chatbot trả lời.") role: "user" | "model";
  @minLength(1) @maxLength(2000) text: string;
}

model ChatbotAskRequest {
  @doc("Câu hỏi mới của người mua.") @minLength(1) @maxLength(500) message: string;
  @doc("Tối đa 10 lượt gần nhất, cũ trước mới sau.") @maxItems(10) history?: ChatTurn[];
}

model ChatbotReply {
  @doc("Câu trả lời dạng văn bản thuần; có thể chứa mã sản phẩm (SP…) và mã đơn shop.") reply: string;
  @doc("Thẻ sản phẩm công khai được nhắc trong câu trả lời (tối đa 4), theo thứ tự xuất hiện.") products: Furniture.Shop.ShopCatalog.ProductCard[];
}

@route("/api/v1/chatbot/messages")
@useAuth(BearerAuth)
interface ShopChatbot {
  @doc("C-054 hỏi chatbot (Gemini + RAG). Kiến thức: sản phẩm đang bán, chính sách sàn và đơn hàng của chính người mua trong phiên. 429 CHATBOT_RATE_LIMITED khi vượt 10 câu/phút hoặc 100 câu/ngày; 503 CHATBOT_UNAVAILABLE khi chưa cấu hình hoặc Gemini không phản hồi.")
  @post ask(@body body: ChatbotAskRequest): ChatbotReply | Account.Failure<400> | Account.Failure<401> | Account.Failure<403> | Account.Failure<429> | Account.Failure<503>;
}
