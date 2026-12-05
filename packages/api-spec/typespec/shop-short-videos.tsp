import "@typespec/http";
import "./buyer-account.tsp";
import "./shop-livestreams.tsp";
using TypeSpec.Http;

@doc("Xem video ngắn của gian hàng (C-070–C-071, R-10, R-23). Công khai; chỉ video của gian hàng đã duyệt và đang hoạt động. Không đếm lượt xem.")
namespace Furniture.Shop.ShopShortVideos;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;

model VideoProduct {
  ...Furniture.Shop.ShopLivestreams.LiveProduct;
}

model VideoStoreRef {
  ...Furniture.Shop.ShopLivestreams.LiveStoreRef;
}

model PublicShortVideo {
  videoId: Id;
  title: string;
  caption: string | null;
  @doc("URL tệp video (MP4/Cloudinary) để phát bằng thẻ video.") videoUrl: string;
  coverImageUrl: string;
  @doc("Thời điểm đăng.") createdAt: utcDateTime;
  store: VideoStoreRef;
  @doc("Sản phẩm gắn kèm theo thứ tự người bán sắp; chỉ gồm sản phẩm còn công khai.") products: VideoProduct[];
}

model PublicShortVideoPage {
  @doc("Cursor trang sau; null khi hết.") nextCursor: string | null;
  items: PublicShortVideo[];
}

@route("/api/v1/short-videos")
interface PublicShortVideos {
  @doc("C-070: video mới đăng trước (createdAt giảm dần, videoId giảm dần). Lọc theo gian hàng khi có storeId.")
  @get listShortVideos(
    @query storeId?: Id,
    @query cursor?: string,
    @query @minValue(1) @maxValue(50) @doc("Mặc định 20.") limit?: int32,
  ): PublicShortVideoPage | Account.Failure<400>;

  @doc("C-071: chi tiết video để xem. Video đã gỡ hoặc gian hàng không công khai trả 404.")
  @get @route("/{videoId}") getShortVideo(@path videoId: Id): PublicShortVideo | Account.Failure<400> | Account.Failure<404>;
}
