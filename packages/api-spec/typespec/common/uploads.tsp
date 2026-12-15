import "@typespec/http";
using TypeSpec.Http;
namespace Common;

@doc("""
Chữ ký tải trực tiếp lên Cloudinary (signed direct upload): trình duyệt POST multipart tới uploadUrl với các trường file, api_key = apiKey, timestamp, signature, public_id = publicId, allowed_formats = allowedFormats nối bằng dấu phẩy và type = deliveryType, giữ nguyên giá trị đã ký. Khi có notificationUrl thì gửi thêm trường notification_url = notificationUrl (đã ký, thiếu hoặc sửa thì Cloudinary từ chối). API chỉ ký, không nhận file; chữ ký hết hạn khoảng 1 giờ sau timestamp. Sau khi tải xong, client gửi secure_url Cloudinary trả về vào trường URL của API nghiệp vụ như trước.
""")
model UploadSignature {
  @doc("Địa chỉ tải lên https://api.cloudinary.com/v1_1/<cloudName>/<resourceType>/upload.") uploadUrl: string;
  cloudName: string;
  @doc("API key công khai của tài khoản Cloudinary, gửi trong trường api_key; không phải secret.") apiKey: string;
  @doc("Giây Unix (UTC) lúc ký.") timestamp: int64;
  @doc("SHA-1 hex theo thuật toán chữ ký tải lên của Cloudinary.") signature: string;
  @doc("public_id đầy đủ (gồm thư mục, không có đuôi) client gửi trong trường public_id: thư mục cuối theo mã nghiệp vụ khi có ngữ cảnh, ngược lại anha/tam/<id người dùng>/<purpose>/<ngẫu nhiên>.") publicId: string;
  resourceType: "image" | "video";
  @doc("authenticated cho ảnh CCCD (không xem được qua URL công khai; API trả URL có chữ ký cho người được phép xem), upload cho các mục đích còn lại.") deliveryType: "upload" | "authenticated";
  @doc("Định dạng được nhận: ảnh jpg, jpeg, png, webp; video mp4, webm. Cloudinary từ chối định dạng khác.") allowedFormats: string[];
  @doc("Dung lượng tối đa: ảnh 5 MB, video 50 MB. Client kiểm tra trước khi tải; Cloudinary không có tham số ký giới hạn dung lượng nên máy chủ tự thực thi: tệp vượt giới hạn bị xóa khi Cloudinary báo về notificationUrl, và lưu bản ghi có ảnh tạm vượt giới hạn trả 400 FILE_TOO_LARGE.") maxBytes: int32;
  @doc("URL công khai Cloudinary gọi sau khi tải xong để máy chủ kiểm tra dung lượng thật. Vắng mặt khi máy chủ chưa cấu hình CLOUDINARY_NOTIFICATION_URL.") notificationUrl?: string;
}
