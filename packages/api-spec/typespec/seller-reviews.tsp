import "@typespec/http";
import "./shop-reviews.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerReviews;
alias Account = Furniture.Shop.BuyerAccount;
alias Reviews = Furniture.Shop.ShopReviews;
alias Id = Account.AddressId;

model SellerReviewQuery {
  @query cursor?: Reviews.ReviewCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query @doc("product: đánh giá sản phẩm; store: đánh giá cửa hàng; không truyền thì lấy cả hai.") kind?: "product" | "store";
  @query rating?: Reviews.Rating;
  @query @doc("false chỉ lấy đánh giá chưa phản hồi; true chỉ lấy đánh giá đã phản hồi.") replied?: boolean;
  @query @doc("Chỉ áp dụng cho đánh giá sản phẩm; gồm đánh giá của mọi biến thể thuộc sản phẩm.") productId?: Id;
}

model SellerReview {
  reviewId: Reviews.ReviewId;
  kind: "product" | "store";
  orderId: Id;
  @doc("Mã hiển thị của đơn shop.") orderCode: string | null;
  @doc("null với đánh giá cửa hàng.") productId: Id | null;
  @doc("Tên sản phẩm theo snapshot dòng hàng; null với đánh giá cửa hàng.") productName: string | null;
  @doc("Tên biến thể (phân loại) đã mua theo snapshot dòng hàng; null với đánh giá cửa hàng.") variantName: string | null;
  rating: int32;
  content: string;
  imageUrls: string[];
  @doc("Tên hiển thị của người mua trong phạm vi đơn hàng của gian hàng.") buyerName: string;
  @doc("Ảnh đại diện của người mua; null khi chưa có.") buyerAvatarUrl: string | null;
  createdAt: utcDateTime;
  reply: Reviews.SellerReply | null;
}

model SellerReviewPage {
  items: SellerReview[];
  nextCursor: Reviews.ReviewCursor | null;
  @doc("Tổng số đánh giá sau khi áp bộ lọc.") total: int32;
  @doc("Số đánh giá chưa phản hồi của gian hàng, không phụ thuộc bộ lọc.") unrepliedCount: int32;
  @doc("Thống kê toàn bộ đánh giá sản phẩm và cửa hàng của gian hàng.") summary: Reviews.RatingSummary;
}

model ReplyInput {
  @minLength(1) @maxLength(1000) @pattern("\\S") content: string;
}
model ReplyCreated { @statusCode statusCode: 201; @body body: SellerReview; }

@route("/api/v1/seller/stores/{storeId}/reviews")
@useAuth(BearerAuth)
interface SellerStoreReviews {
  @doc("S-032 liệt kê đánh giá sản phẩm và cửa hàng của gian hàng thuộc người bán đang đăng nhập; mới nhất trước, cùng thời điểm theo ReviewId giảm dần. Gian hàng không thuộc người bán trả 404.")
  @get listSellerReviews(@path storeId: Id, ...SellerReviewQuery): SellerReviewPage | Account.Failure<400> | Account.PrivateErrors;
  @doc("S-033 phản hồi một lần cho đánh giá thuộc gian hàng; không sửa hoặc xóa. Đã phản hồi trả 409. Ghi phản hồi và thông báo người mua trong cùng giao dịch.")
  @post @route("/{reviewId}/reply") replyToReview(@path storeId: Id, @path reviewId: Reviews.ReviewId, @body body: ReplyInput): ReplyCreated | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
