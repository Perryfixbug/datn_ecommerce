import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

@doc("Xem livestream của gian hàng (C-067–C-069, R-10, R-26). Video phát từ máy chủ MediaMTX qua WebRTC (WHEP): client mở playback.hdUrl hoặc playback.sdUrl; API chỉ trả thông tin phiên, sản phẩm và bình luận. Client làm mới bằng polling.")
namespace Furniture.Shop.ShopLivestreams;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias PublicErrors = Account.Failure<400> | Account.Failure<404>;

@doc("ChuanBi: đã tạo, chưa phát; DangPhat: đang phát cho người xem; DaKetThuc: đã kết thúc.")
union LivestreamStatus { "ChuanBi", "DangPhat", "DaKetThuc" }

@doc("OBS: người bán phát bằng phần mềm qua RTMP; Camera: phát từ trình duyệt qua WebRTC (WHIP).")
union LivestreamSource { "OBS", "Camera" }

@minLength(1) @maxLength(200) @pattern("\\S") scalar LiveCommentContent extends string;

model LiveProduct {
  productId: Id;
  @doc("Mã sản phẩm công khai (SP…) dùng trên URL; null với dữ liệu cũ chưa có mã.") productCode: string | null;
  name: string;
  @doc("Ảnh đầu tiên hiện tại; null nếu không có.") imageUrl: string | null;
  @doc("Giá thấp nhất trong các biến thể (VND, chuỗi số nguyên); null khi chưa có biến thể.") minPrice: string | null;
  @doc("Trạng thái hiện tại; người xem chỉ thấy sản phẩm còn công khai.") status: "Hien" | "An" | "Khoa";
}

model LiveStoreRef {
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…).") code: string | null;
  name: string;
  imageUrl: string | null;
}

model PublicLivestreamSummary {
  streamId: Id;
  title: string;
  coverImageUrl: string;
  @doc("Số kết nối đang xem theo máy chủ media, làm mới tối đa 10 giây một lần.") viewerCount: int32;
  startedAt: utcDateTime | null;
  store: LiveStoreRef;
}

model PublicLivestreamPage {
  @doc("Cursor trang sau; null khi hết.") nextCursor: string | null;
  items: PublicLivestreamSummary[];
}

model LivePlayback {
  @doc("WHEP 720p (video gốc của người bán).") hdUrl: string;
  @doc("WHEP 480p do máy chủ chuyển mã.") sdUrl: string;
}

model PublicLivestream {
  ...PublicLivestreamSummary;
  status: LivestreamStatus;
  @doc("URL WHEP để xem; chỉ có khi phiên đang phát.") playback: LivePlayback | null;
  endedAt: utcDateTime | null;
  @doc("Sản phẩm đang ghim nổi bật; null khi không ghim hoặc sản phẩm không còn công khai.") pinnedProduct: LiveProduct | null;
  @doc("Sản phẩm của phiên theo thứ tự người bán sắp; chỉ gồm sản phẩm còn công khai.") products: LiveProduct[];
}

model PublicLiveComment {
  commentId: Id;
  @doc("Tên rút gọn: tên gọi + chữ đầu họ và tên đệm, ví dụ \"Ngô Thành Trung\" → \"TrungNT\".") authorName: string;
  content: string;
  createdAt: utcDateTime;
}

@doc("""
Luồng Server-Sent Events của bình luận. Bình luận không lưu database: khi mở luồng, máy
chủ gửi lại tối đa 50 bình luận gần nhất của phiên rồi tới các sự kiện mới:
- comment: một bình luận dạng PublicLiveComment; luồng của người bán có thêm cờ hidden;
- hide: người bán ẩn bình luận, dữ liệu { commentId };
- end: phiên kết thúc, máy chủ đóng luồng;
- ping: giữ kết nối, mỗi 20 giây.
""")
model LiveCommentStream {
  @header contentType: "text/event-stream";
  @body body: string;
}

model LiveCommentInput {
  content: LiveCommentContent;
}

model LiveCommentCreated { @statusCode statusCode: 201; @body body: PublicLiveComment; }

@route("/api/v1/livestreams")
interface PublicLivestreams {
  @doc("C-067: phiên đang phát, mới bắt đầu trước. Lọc theo gian hàng khi có storeId.")
  @get listLivestreams(
    @query storeId?: Id,
    @query cursor?: string,
    @query @minValue(1) @maxValue(50) @doc("Mặc định 20.") limit?: int32,
  ): PublicLivestreamPage | Account.Failure<400>;

  @doc("C-068: chi tiết phiên cho trang xem. Phiên chưa phát hoặc gian hàng không công khai trả 404; phiên đã kết thúc vẫn đọc được (playback null).")
  @get @route("/{streamId}") getLivestream(@path streamId: Id): PublicLivestream | PublicErrors;

  @doc("C-069: luồng SSE bình luận cho người xem, không gồm bình luận người bán đã ẩn. Phiên đã kết thúc chỉ nhận sự kiện end.")
  @get @route("/{streamId}/comments/stream") streamLivestreamComments(
    @path streamId: Id,
  ): LiveCommentStream | PublicErrors;

  @doc("C-069: người mua gửi bình luận khi phiên đang phát; tối đa 1 bình luận mỗi 2 giây (429 TOO_MANY_REQUESTS). Phiên không phát trả 409 LIVESTREAM_NOT_LIVE.")
  @post @route("/{streamId}/comments") @useAuth(BearerAuth)
  createLivestreamComment(
    @path streamId: Id,
    @body body: LiveCommentInput,
  ): LiveCommentCreated | Account.PrivateErrors | Account.Failure<400> | Account.Failure<409> | Account.Failure<429>;
}
