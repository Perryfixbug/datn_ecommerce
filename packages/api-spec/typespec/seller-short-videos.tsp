import "@typespec/http";
import "./seller-account.tsp";
using TypeSpec.Http;

@doc("Video ngắn của cửa hàng S-059–S-061 (R-10: thay bài viết; tách khỏi livestream). Media là URL; client tải file qua POST /api/v1/uploads/signature (purpose video, video-cover). Không đếm lượt xem; gỡ là xóa cứng (R-23).")
namespace Furniture.Shop.SellerShortVideos;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Media = Furniture.Shop.SellerAccount.StoreMediaUrl;
alias Errors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;

@minLength(1) @maxLength(150) @pattern("\\S") scalar VideoTitle extends string;
@maxLength(2000) scalar VideoCaption extends string;

model ShortVideoInput {
  @doc("Tiêu đề hiển thị.") title: VideoTitle;
  @doc("Mô tả ngắn; bỏ trống hoặc null nếu không có.") caption?: VideoCaption | null;
  @doc("URL tệp video (https hoặc đường dẫn tương đối).") videoUrl: Media;
  @doc("URL ảnh bìa; bỏ trống hoặc null khi video là Cloudinary của hệ thống thì API lấy khung hình giây 1 (.../video/upload/so_1/<public_id>.jpg). Video ngoài hệ thống bắt buộc có ảnh bìa, thiếu trả 400 COVER_IMAGE_REQUIRED.") coverImageUrl?: Media | null;
  @doc("Sản phẩm gắn kèm: không trùng, thuộc chính cửa hàng, chưa xóa và không bị khóa; thứ tự là thứ tự hiển thị.")
  @maxItems(6)
  productIds?: Id[];
}

model ShortVideoUpdate {
  title?: VideoTitle;
  caption?: VideoCaption | null;
  videoUrl?: Media;
  @doc("Không gửi: giữ ảnh bìa hiện tại, trừ khi ảnh bìa đang là khung hình tự lấy của video cũ và videoUrl đổi thì lấy lại từ video mới. null: lấy khung hình từ video (mới hoặc hiện tại) nếu là Cloudinary của hệ thống, ngược lại 400 COVER_IMAGE_REQUIRED.") coverImageUrl?: Media | null;
  @doc("Khi truyền thì thay toàn bộ danh sách gắn kèm; mảng rỗng là bỏ hết.")
  @maxItems(6)
  productIds?: Id[];
}

model TaggedProduct {
  productId: Id;
  name: string;
  @doc("Ảnh đầu tiên hiện tại; null nếu không có.") imageUrl: string | null;
  @doc("Trạng thái hiện tại; sản phẩm An/Khoa vẫn giữ liên kết nhưng bề mặt công khai không hiển thị.") status: "Hien" | "An" | "Khoa";
}

model ShortVideo {
  videoId: Id;
  title: string;
  caption: string | null;
  videoUrl: string;
  coverImageUrl: string;
  products: TaggedProduct[];
  @doc("Thời điểm đăng (tạo).") createdAt: utcDateTime;
  updatedAt: utcDateTime;
}

model ShortVideoList {
  @doc("Cursor trang sau; null khi hết.") nextCursor: string | null;
  @doc("Tổng video khớp bộ lọc.") total: int64;
  items: ShortVideo[];
}

model ShortVideoCreated { @statusCode statusCode: 201; @body body: ShortVideo; }

@route("/api/v1/seller/stores/{storeId}/short-videos")
@useAuth(BearerAuth)
interface SellerShortVideos {
  @doc("Danh sách quản lý/lịch sử đăng video của cửa hàng, mới nhất trước (createdAt giảm dần, videoId giảm dần).")
  @get list(
    @path storeId: Id,
    @query cursor?: string,
    @query @minValue(1) @maxValue(50) @doc("Mặc định 20.") limit?: int32,
    @query @maxLength(150) @doc("Tìm theo tiêu đề, không phân biệt hoa thường.") search?: string,
  ): ShortVideoList | Errors;

  @doc("S-059 đăng video ngắn; công bố ngay, không qua duyệt thủ công.")
  @post create(@path storeId: Id, @body body: ShortVideoInput): ShortVideoCreated | Errors;

  @get @route("/{videoId}") getShortVideo(@path storeId: Id, @path videoId: Id): ShortVideo | Errors;

  @doc("S-060 cập nhật một phần.")
  @patch @route("/{videoId}") update(@path storeId: Id, @path videoId: Id, @body body: ShortVideoUpdate): ShortVideo | Errors;

  @doc("S-061 gỡ video bằng xóa cứng (R-23): xóa bản ghi video và liên kết sản phẩm gắn kèm; sau khi gỡ không còn trong danh sách, chi tiết hay bề mặt công khai. Không đếm lượt xem.")
  @delete @route("/{videoId}") remove(@path storeId: Id, @path videoId: Id): Account.NoContent | Errors;
}
