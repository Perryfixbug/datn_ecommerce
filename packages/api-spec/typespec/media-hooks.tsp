import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

@doc("Hook nội bộ máy chủ MediaMTX gọi để xác thực phát/xem livestream (R-26). Không dùng phiên người dùng; bảo vệ bằng secret dùng chung trong query.")
namespace Furniture.Shop.MediaHooks;
alias Account = Furniture.Shop.BuyerAccount;

@doc("Thân yêu cầu xác thực HTTP của MediaMTX; các trường không gửi coi như rỗng.")
model MediaAuthRequest {
  user?: string;
  password?: string;
  token?: string;
  ip?: string;
  @doc("publish | read | playback | api | metrics | pprof") action: string;
  path?: string;
  @doc("rtsp | rtmp | hls | webrtc | srt | moq") protocol?: string;
  id?: string | null;
  query?: string;
  userAgent?: string;
}

model MediaAuthAllowed { @statusCode statusCode: 200; }

@route("/api/v1/media/auth")
interface MediaAuth {
  @doc("Cho phép (200) hoặc từ chối (401). Phát vào live<id> cần stream key của phiên chưa kết thúc; xem live<id>_hd/_sd chỉ khi phiên đang phát; tài khoản nội bộ transcoder dùng MEDIA_SECRET. Sai hoặc thiếu secret trả 401.")
  @post authorize(
    @query @doc("MEDIA_SECRET cấu hình chung cho API và MediaMTX.") secret?: string,
    @body body: MediaAuthRequest,
  ): MediaAuthAllowed | Account.Failure<401>;
}
