import "@typespec/http";
import "./common/conventions.tsp";
import "./common/uploads.tsp";
using TypeSpec.Http;
namespace AdminUploads;
model Failure<Code extends int32> { @statusCode statusCode: Code; @body body: Common.ErrorResponse; }

@doc("Mục đích tải lên của quản trị: homepage-media là ảnh banner/quảng cáo trang chủ.")
model UploadSignatureInput {
  purpose: "homepage-media";
  @doc("Nhãn ngắn để đặt tên file (ví dụ tiêu đề banner); được chuyển thành chữ thường không dấu.") @minLength(1) @maxLength(60) name?: string;
}

interface Uploads {
  @doc("Cấp chữ ký tải ảnh trang chủ lên Cloudinary; cần quyền sửa trang chủ (QuanTriVien, NhanVienVanHanh). 400 khi purpose sai, 403 khi thiếu quyền, 503 UPLOAD_UNAVAILABLE khi máy chủ chưa cấu hình Cloudinary.")
  @post @route("/signature") createUploadSignature(@body body: UploadSignatureInput): Common.UploadSignature | Failure<400> | Failure<401> | Failure<403> | Failure<503>;
}
