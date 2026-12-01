import "@typespec/http";
import "./buyer-account.tsp";
import "./seller-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopReviews;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Media = Furniture.Shop.SellerAccount.StoreMediaUrl;

@doc("ID đánh giá có tiền tố: product:orderId:storeId:variantId cho đánh giá sản phẩm (lưu theo dòng biến thể của đơn shop, R-25), store:orderId:storeId cho đánh giá cửa hàng; mỗi thành phần là bigint dương.")
@pattern("^(product:[1-9][0-9]{0,18}:[1-9][0-9]{0,18}:[1-9][0-9]{0,18}|store:[1-9][0-9]{0,18}:[1-9][0-9]{0,18})$")
scalar ReviewId extends string;

@doc("Cursor gồm thời điểm đánh giá UTC và ReviewId, ngăn bằng |; trang kế tiếp lấy bản ghi cũ hơn.")
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z\\|(product|store):[0-9:]{3,80}$")
scalar ReviewCursor extends string;

@doc("Số sao nguyên từ 1 đến 5.")
@minValue(1) @maxValue(5) scalar Rating extends int32;

@doc("Nội dung đánh giá; đã cắt khoảng trắng hai đầu phía backend.")
@minLength(1) @maxLength(2000) @pattern("\\S") scalar ReviewContent extends string;

model ReviewFields {
  rating: Rating;
  content: ReviewContent;
  @doc("Tối đa 6 URL ảnh; client tải ảnh qua POST /api/v1/uploads/signature (purpose review-image) rồi gửi URL.")
  @maxItems(6) imageUrls?: Media[];
}

@doc("Đánh giá lưu theo biến thể (R-25): mỗi dòng biến thể của đơn shop một đánh giá, khóa DanhGia (idDonHang, idCuaHang, idBienThe).")
model ProductReviewInput {
  @doc("Biến thể của một dòng hàng thuộc chính đơn shop này.")
  variantId: Id;
  ...ReviewFields;
}

model StoreReviewInput { ...ReviewFields; }

model SellerReply {
  content: string;
  repliedAt: utcDateTime;
}

@doc("Đánh giá công khai: chỉ lộ tên hiển thị đã che của người mua, không lộ ID tài khoản hay mã đơn.")
model PublicReview {
  reviewId: ReviewId;
  rating: int32;
  content: string;
  imageUrls: string[];
  @doc("Tên người mua đã che một phần, ví dụ \"N***n\".")
  reviewerName: string;
  @doc("Tên biến thể (phân loại) đã mua theo snapshot dòng hàng; null với đánh giá cửa hàng.")
  variantName: string | null;
  createdAt: utcDateTime;
  reply: SellerReply | null;
}

@doc("Số đánh giá theo từng mức sao, one là 1 sao đến five là 5 sao.")
model RatingBreakdown {
  one: int32;
  two: int32;
  three: int32;
  four: int32;
  five: int32;
}

model RatingSummary {
  @doc("Điểm trung bình làm tròn một chữ số thập phân; null khi chưa có đánh giá.")
  average: float64 | null;
  total: int32;
  breakdown: RatingBreakdown;
}

model ReviewListQuery {
  @query cursor?: ReviewCursor;
  @query @minValue(1) @maxValue(50) limit?: int32 = 10;
  @query @doc("Lọc đúng số sao; không truyền thì lấy tất cả.") rating?: Rating;
  @query @doc("true chỉ lấy đánh giá có ảnh.") withImages?: boolean;
}

model PublicReviewPage {
  items: PublicReview[];
  nextCursor: ReviewCursor | null;
  @doc("Tổng số đánh giá sau khi áp bộ lọc.") total: int32;
  @doc("Thống kê của toàn bộ đánh giá, không phụ thuộc bộ lọc, dùng cho thanh lọc theo sao.") summary: RatingSummary;
}

model OwnReview {
  reviewId: ReviewId;
  rating: int32;
  content: string;
  imageUrls: string[];
  createdAt: utcDateTime;
  reply: SellerReply | null;
}

@doc("Một dòng biến thể của đơn shop; mỗi dòng được đánh giá riêng một lần (R-25).")
model ReviewableLine {
  productId: Id;
  variantId: Id;
  @doc("Tên sản phẩm theo snapshot dòng hàng.") productName: string;
  @doc("Tên biến thể (phân loại) theo snapshot dòng hàng.") variantName: string;
  @doc("Ảnh biến thể, nếu không có thì ảnh sản phẩm.") imageUrl: string | null;
  @doc("Đánh giá đã gửi cho dòng này; null khi chưa đánh giá.") review: OwnReview | null;
}

@doc("Tình trạng đánh giá của một đơn shop thuộc người mua.")
model OrderReviewStatus {
  orderId: Id;
  storeId: Id;
  storeName: string;
  @doc("true khi đơn shop Hoàn thành (trạng thái DaNhan của OrderCommon.ShopOrderStatus, không có hoàn hàng đang xử lý) và còn trong hạn 30 ngày.") canReview: boolean;
  @doc("Hạn cuối gửi đánh giá = thời điểm Hoàn thành + 30 ngày; null khi đơn chưa Hoàn thành.") reviewDeadline: utcDateTime | null;
  @doc("Các dòng biến thể của đơn shop, theo variantId tăng dần.") lines: ReviewableLine[];
  storeReview: OwnReview | null;
}

model ReviewCreated { @statusCode statusCode: 201; @body body: OwnReview; }

alias WriteErrors = Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;

@route("/api/v1/products/{productId}/reviews")
interface ShopProductReviews {
  @doc("C-021 đọc công khai đánh giá của sản phẩm đang được công bố, gộp đánh giá của mọi biến thể (R-25); mới nhất trước, cùng thời điểm theo orderId rồi variantId giảm dần. Sản phẩm không công khai trả 404.")
  @get listProductReviews(@path productId: Id, ...ReviewListQuery): PublicReviewPage | Account.Failure<400> | Account.Failure<404>;
}

@route("/api/v1/stores/{storeId}/reviews")
interface ShopStoreReviews {
  @doc("C-045 đọc công khai đánh giá cửa hàng của gian hàng đã duyệt và đang hiển thị; cùng thứ tự và cursor với C-021.")
  @get listStoreReviews(@path storeId: Id, ...ReviewListQuery): PublicReviewPage | Account.Failure<400> | Account.Failure<404>;
}

@route("/api/v1/orders/{orderId}/stores/{storeId}")
@useAuth(BearerAuth)
interface ShopOrderReviews {
  @doc("C-044/C-045 đọc các dòng biến thể có thể đánh giá, đánh giá đã gửi và hạn đánh giá của đơn shop thuộc người mua. Đơn của người khác trả 404.")
  @get @route("/reviews") getOrderReviewStatus(@path orderId: Id, @path storeId: Id): OrderReviewStatus | Account.Failure<400> | Account.PrivateErrors;
  @doc("C-044 đánh giá một dòng biến thể của đơn shop Hoàn thành trong 30 ngày. Mỗi dòng biến thể một đánh giá (R-25), không sửa, công bố ngay; biến thể không thuộc đơn trả 400; đã đánh giá, quá hạn, đơn chưa Hoàn thành hoặc đang hoàn hàng trả 409.")
  @post @route("/reviews") createProductReview(@path orderId: Id, @path storeId: Id, @body body: ProductReviewInput): ReviewCreated | WriteErrors;
  @doc("C-045 đánh giá cửa hàng một lần cho mỗi đơn shop Hoàn thành trong 30 ngày; không sửa, công bố ngay. Đã đánh giá hoặc quá hạn trả 409.")
  @post @route("/store-review") createStoreReview(@path orderId: Id, @path storeId: Id, @body body: StoreReviewInput): ReviewCreated | WriteErrors;
}
