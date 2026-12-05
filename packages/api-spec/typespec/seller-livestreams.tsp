import "@typespec/http";
import "./seller-account.tsp";
import "./shop-livestreams.tsp";
using TypeSpec.Http;

@doc("Livestream của gian hàng S-055–S-058 qua máy chủ MediaMTX tự vận hành (R-26). Người bán phát 720p bằng OBS (RTMP) hoặc camera trình duyệt (WebRTC WHIP); máy chủ chuyển mã thêm 480p để người xem chọn 720p hoặc 480p (WebRTC WHEP). Mỗi phiên có stream key riêng; mỗi gian hàng chỉ có một phiên chưa kết thúc. Chưa cấu hình máy chủ media hoặc máy chủ không phản hồi trả 503 LIVESTREAM_UNAVAILABLE.")
namespace Furniture.Shop.SellerLivestreams;
alias Account = Furniture.Shop.BuyerAccount;
alias Live = Furniture.Shop.ShopLivestreams;
alias Id = Account.AddressId;
alias Media = Furniture.Shop.SellerAccount.StoreMediaUrl;
alias Errors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;
alias MediaErrors = Errors | Account.Failure<503>;

@minLength(1) @maxLength(150) @pattern("\\S") scalar LivestreamTitle extends string;

model LivestreamInput {
  @doc("Tiêu đề hiển thị cho người xem.") title: LivestreamTitle;
  @doc("URL ảnh bìa (tải qua POST /api/v1/uploads/signature với purpose video-cover).") coverImageUrl: Media;
  source: Live.LivestreamSource;
  @doc("Sản phẩm giới thiệu: không trùng, thuộc chính cửa hàng, chưa xóa, đang hiển thị; thứ tự là thứ tự hiển thị.")
  @maxItems(20)
  productIds?: Id[];
}

model LivestreamProductsInput {
  @doc("Thay toàn bộ danh sách sản phẩm của phiên; mảng rỗng là bỏ hết.")
  @maxItems(20)
  productIds: Id[];
  @doc("Sản phẩm ghim nổi bật, phải nằm trong productIds; null hoặc bỏ trống là không ghim.") pinnedProductId?: Id | null;
}

model SellerLivestream {
  streamId: Id;
  title: string;
  coverImageUrl: string;
  source: Live.LivestreamSource;
  status: Live.LivestreamStatus;
  pinnedProductId: Id | null;
  @doc("Số kết nối đang xem (720p và 480p) theo máy chủ media, làm mới tối đa 10 giây một lần; 0 khi không phát.") viewerCount: int32;
  @doc("Số người xem cao nhất ghi nhận trong phiên.") peakViewerCount: int32;
  @doc("Tổng bình luận, gồm cả bình luận đã ẩn.") commentCount: int32;
  startedAt: utcDateTime | null;
  endedAt: utcDateTime | null;
  createdAt: utcDateTime;
  products: Live.LiveProduct[];
}

model SellerLivestreamList {
  @doc("Cursor trang sau; null khi hết.") nextCursor: string | null;
  items: SellerLivestream[];
}

model LivestreamIngest {
  @doc("Server URL cho OBS, ví dụ rtmp://live.example.com:1935/.") rtmpUrl: string;
  @doc("Stream key cho OBS (tên luồng kèm thông tin xác thực); chỉ dùng được cho phiên này.") streamKey: string;
  @doc("URL WHIP cho camera trình duyệt.") whipUrl: string;
  @doc("Mật khẩu phát qua WHIP (Authorization: Basic với tên đăng nhập publishUser).") publishPassword: string;
  publishUser: string;
  @doc("Cấu hình phát khuyến nghị: 1280×720, 30 fps, CBR.") width: int32;
  height: int32;
  maxFramerate: int32;
  maxBitrateKbps: int32;
}

model SellerLiveComment {
  commentId: Id;
  authorName: string;
  content: string;
  @doc("Người bán đã ẩn; người xem không còn thấy.") hidden: boolean;
  createdAt: utcDateTime;
}

model SellerLiveCommentList {
  @doc("Bình luận cũ → mới. Không gửi after: 50 bình luận mới nhất; có after: bình luận sau commentId đó (tối đa 100).") items: SellerLiveComment[];
}

model LivestreamCreated { @statusCode statusCode: 201; @body body: SellerLivestream; }

@route("/api/v1/seller/stores/{storeId}/livestreams")
@useAuth(BearerAuth)
interface SellerLivestreams {
  @doc("Danh sách và lịch sử phiên live của cửa hàng, mới tạo trước.")
  @get list(
    @path storeId: Id,
    @query cursor?: string,
    @query @minValue(1) @maxValue(50) @doc("Mặc định 20.") limit?: int32,
  ): SellerLivestreamList | Errors;

  @doc("S-055 tạo phiên (trạng thái ChuanBi). Mỗi phiên có stream key riêng. Gian hàng chưa được bán trả 409 STORE_NOT_SELLING; đã có phiên chưa kết thúc trả 409 LIVESTREAM_ALREADY_OPEN.")
  @post create(@path storeId: Id, @body body: LivestreamInput): LivestreamCreated | MediaErrors;

  @doc("Chi tiết phiên; khi đang phát thì cập nhật lượt xem và tự kết thúc nếu máy chủ media mất tín hiệu quá 2 phút.")
  @get @route("/{streamId}") getLivestream(@path storeId: Id, @path streamId: Id): SellerLivestream | MediaErrors;

  @doc("Thông tin phát (server URL, stream key) cho OBS hoặc camera trình duyệt. Phiên đã kết thúc trả 409 LIVESTREAM_ENDED.")
  @get @route("/{streamId}/ingest") getIngest(@path storeId: Id, @path streamId: Id): LivestreamIngest | MediaErrors;

  @doc("S-055 bắt đầu: yêu cầu máy chủ media đã nhận luồng (409 STREAM_NOT_RECEIVED nếu chưa). Luồng cao hơn 720p bị ngắt và trả 409 STREAM_QUALITY_EXCEEDED. Gọi lại khi đang phát trả phiên hiện tại.")
  @post @route("/{streamId}/start") start(@path storeId: Id, @path streamId: Id): SellerLivestream | MediaErrors;

  @doc("S-056 thay danh sách sản phẩm và sản phẩm ghim. Sản phẩm sai cửa hàng, đã xóa hoặc không hiển thị trả 400; phiên đã kết thúc trả 409.")
  @put @route("/{streamId}/products") setProducts(
    @path storeId: Id,
    @path streamId: Id,
    @body body: LivestreamProductsInput,
  ): SellerLivestream | Errors;

  @doc("S-057 bình luận của phiên, gồm cả bình luận đã ẩn.")
  @get @route("/{streamId}/comments") listComments(
    @path storeId: Id,
    @path streamId: Id,
    @query after?: Id,
  ): SellerLiveCommentList | Errors;

  @doc("S-057 ẩn bình luận vi phạm; ẩn lại bình luận đã ẩn vẫn trả 204.")
  @post @route("/{streamId}/comments/{commentId}/hide") hideComment(
    @path storeId: Id,
    @path streamId: Id,
    @path commentId: Id,
  ): Account.NoContent | Errors;

  @doc("S-058 kết thúc: ngắt luồng đang phát; stream key của phiên hết hiệu lực nên phần mềm phát tự kết nối lại cũng không phát tiếp. Không lưu video. Phiên đã kết thúc trả 409 LIVESTREAM_ENDED.")
  @post @route("/{streamId}/end") end(@path storeId: Id, @path streamId: Id): SellerLivestream | MediaErrors;
}
