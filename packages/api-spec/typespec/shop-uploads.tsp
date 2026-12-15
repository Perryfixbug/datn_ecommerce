import "@typespec/http";
import "./common/uploads.tsp";
import "./buyer-account.tsp";
import "./order-common.tsp";
import "./shop-support.tsp";
using TypeSpec.Http;

@doc("Ký tải ảnh/video trực tiếp lên Cloudinary cho người mua và người bán.")
namespace Furniture.Shop.ShopUploads;
alias Account = Furniture.Shop.BuyerAccount;

@doc("""
Mục đích tải lên quyết định thư mục, loại tài nguyên và quyền: người bán dùng store-image, store-banner, product-image, variant-image, video (video ngắn), video-cover, identity (ảnh CCCD, riêng tư) và evidence; người mua dùng evidence, review-image và avatar (ảnh đại diện, luôn vào thư mục anha/nguoi-mua/<chuỗi ổn định theo tài khoản>/, không nhận ngữ cảnh). Mục đích ngoài vai trò trả 403.

Ngữ cảnh tùy chọn đặt file thẳng vào thư mục cuối theo mã nghiệp vụ: store-image/store-banner dùng storeCode; product-image/variant-image dùng productCode (storeCode nếu gửi phải khớp); video/video-cover dùng videoId (storeCode nếu gửi phải khớp); evidence dùng caseCode; review-image dùng orderCode; identity luôn vào thư mục riêng của người bán. Trường ngữ cảnh không thuộc purpose trả 400 UPLOAD_CONTEXT_MISMATCH; mã không tồn tại hoặc không thuộc người gọi trả 404. Thiếu ngữ cảnh thì file vào thư mục tạm anha/tam/<id người dùng>/… và được chuyển vào thư mục cuối khi lưu bản ghi.
""")
model UploadSignatureInput {
  purpose: "store-image" | "store-banner" | "product-image" | "variant-image" | "video" | "video-cover" | "identity" | "evidence" | "review-image" | "avatar";
  @doc("Mã gian hàng (CH…) thuộc người bán.") storeCode?: Common.PublicCode;
  @doc("Mã sản phẩm (SP…) thuộc gian hàng của người bán.") productCode?: Common.PublicCode;
  @doc("Mã hồ sơ: hoàn hàng (HH…), tranh chấp (TC…), báo cáo (BC…) hoặc khiếu nại (<mã đơn>-<n>). Người mua cần là chủ hồ sơ; người bán chỉ dùng hoàn hàng/tranh chấp của gian hàng mình.") caseCode?: Furniture.Shop.ShopSupport.CaseCode;
  @doc("Mã đơn shop (DS…) của người mua, cho ảnh đánh giá.") orderCode?: Common.PublicCode;
  @doc("ID video ngắn thuộc gian hàng của người bán.") videoId?: Furniture.Shop.OrderCommon.EntityId;
  @doc("Nhãn ngắn để đặt tên file (ví dụ tên biến thể, mat-truoc/mat-sau cho CCCD); được chuyển thành chữ thường không dấu.") @minLength(1) @maxLength(60) name?: string;
}

@useAuth(BearerAuth)
interface ShopUploads {
  @doc("Cấp chữ ký tải lên Cloudinary theo mục đích và vai trò. 400 khi purpose hoặc ngữ cảnh sai, 403 khi vai trò không được dùng purpose, 404 khi mã ngữ cảnh không thuộc người gọi, 503 UPLOAD_UNAVAILABLE khi máy chủ chưa cấu hình Cloudinary.")
  @post @route("/api/v1/uploads/signature") createUploadSignature(@body body: UploadSignatureInput): Common.UploadSignature | Account.Failure<400> | Account.Failure<401> | Account.Failure<403> | Account.Failure<404> | Account.Failure<503>;
}

@doc("Thân thông báo Cloudinary (JSON như phản hồi tải lên, tên trường snake_case của Cloudinary): máy chủ dùng notification_type, public_id, resource_type, type và bytes; trường khác bỏ qua.")
model CloudinaryUploadNotification is Record<unknown>;

model NotificationAccepted { @statusCode statusCode: 204; }

@route("/api/v1/uploads/cloudinary-notification")
interface CloudinaryNotifications {
  @doc("Cloudinary gọi sau mỗi lần tải lên có notification_url. Không dùng phiên người dùng; xác thực bằng X-Cld-Signature = SHA-1 hex của (thân gốc + X-Cld-Timestamp + API secret), timestamp không cũ quá 2 giờ, sai hoặc thiếu trả 401. Tệp trong thư mục anha/ vượt giới hạn (ảnh 5 MB, video 50 MB) bị xóa khỏi Cloudinary. Luôn trả 204 khi chữ ký hợp lệ, kể cả thông báo không phải upload.")
  @post receive(
    @header("X-Cld-Signature") signature?: string,
    @header("X-Cld-Timestamp") timestamp?: string,
    @body body: CloudinaryUploadNotification,
  ): NotificationAccepted | Account.Failure<401>;
}
