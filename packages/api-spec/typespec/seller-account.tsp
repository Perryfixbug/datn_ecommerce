import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerAccount;
alias Account = Furniture.Shop.BuyerAccount;

@route("/api/v1/seller/auth")
interface SellerAuth {
  @post @route("/register") register(@body body: Account.RegisterInput): Account.Created | Account.Failure<400> | Account.Failure<409>;
  @post @route("/password-recovery") recover(@body body: Account.RecoveryInput): Account.Accepted | Account.Failure<400> | Account.Failure<503>;
  @post @route("/password-reset") reset(@body body: Account.ResetInput): Account.NoContent | Account.Failure<400> | Account.Failure<409>;
}

@route("/api/v1/seller/me")
@useAuth(BearerAuth)
interface SellerProfile {
  @get getProfile(): Account.Profile | Account.PrivateErrors;
  @patch updateProfile(@body body: Account.ProfileUpdate): Account.Profile | Account.Failure<400> | Account.PrivateErrors;
  @post @route("/password") changePassword(@body body: Account.PasswordChange): Account.NoContent | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
model SubmittedStore {
  storeId: Common.ApiId;
  verificationStatus: "ChoDuyet";
  @format("date-time") submittedAt: string;
}
@route("/api/v1/seller/stores/{storeId}/submission")
@useAuth(BearerAuth)
interface SellerStoreSubmission {
  @doc("Gửi lại hồ sơ cửa hàng ChuaNop/TuChoi để duyệt. Cần đã lưu hồ sơ chủ (400 OWNER_PROFILE_REQUIRED); nhân viên có quyền duyệt nhận thông báo trong cùng giao dịch.")
  @post submit(@path storeId: Account.AddressId): SubmittedStore | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
@maxLength(255) @pattern("^(?!.*\\x5c)(https://[^/\\s]+/|/(?!/))[^\\s]*$") scalar StoreMediaUrl extends string;
model StoreSummary {
  storeId: Common.ApiId;
  name: string;
  code: string | null;
  province: string;
  status: "HoatDong" | "TamDong" | "BiKhoa";
  verificationStatus: "ChuaNop" | "ChoDuyet" | "DaXacMinh" | "TuChoi";
}
model StoreList { items: StoreSummary[]; total: int32; }
model StoreDetails extends StoreSummary {
  imageUrl: string | null;
  description: string | null;
  ward: string;
  address: string;
  phone: string;
  rejectionReason: string | null;
  @doc("Yêu cầu đổi tên/SĐT/địa chỉ gần nhất còn cần người bán chú ý: đang chờ sàn duyệt hoặc bị từ chối; null khi không có hoặc yêu cầu gần nhất đã được duyệt/hủy.")
  infoChange: StoreInfoChange | null;
}
@doc("Giá trị đề nghị trong yêu cầu đổi thông tin; trường không đổi là null. Địa chỉ trả bằng tên tỉnh/xã như hồ sơ cửa hàng.")
model StoreInfoChangeValues {
  name: string | null;
  phone: string | null;
  province: string | null;
  ward: string | null;
  address: string | null;
}
model StoreInfoChange {
  changeId: Common.ApiId;
  status: "ChoDuyet" | "TuChoi";
  requested: StoreInfoChangeValues;
  rejectionReason: string | null;
  submittedAt: utcDateTime;
  reviewedAt: utcDateTime | null;
}
@doc("Mô tả và ảnh đại diện có hiệu lực ngay; tên, SĐT, địa chỉ đổi qua POST /{storeId}/info-change.")
model StoreUpdate {
  @maxLength(2000) description?: string | null;
  imageUrl?: StoreMediaUrl | null;
}
@doc("Đổi tên, SĐT hoặc địa chỉ cửa hàng; cần ít nhất một trường khác giá trị hiện tại (400 NOTHING_TO_CHANGE).")
model StoreInfoChangeInput {
  @minLength(1) @maxLength(100) @pattern("\\S") name?: string;
  phone?: StorePhone;
  address?: StoreAddressInput;
}
model DeviceAppearance {
  @minLength(1) @maxLength(50) @pattern("^[A-Za-z0-9_-]+$") coverTemplate?: string | null;
  coverImageUrl?: StoreMediaUrl | null;
  @maxItems(10) bannerUrls?: StoreMediaUrl[];
  @maxItems(4) featuredProductIds?: Account.AddressId[];
}
model StoreAppearanceUpdate { desktop?: DeviceAppearance; mobile?: DeviceAppearance; }
model StoreCategories { @maxItems(100) categoryIds: Account.AddressId[]; }
model StoreAppearance {
  desktop: DeviceAppearance;
  mobile: DeviceAppearance;
  categoryIds: Account.AddressId[];
}
@pattern("^0[0-9]{9}$") @doc("Số điện thoại Việt Nam 10 số bắt đầu bằng 0, cùng định dạng đăng ký tài khoản.") scalar StorePhone extends string;
@pattern("^[0-9]{12}$") @doc("Số căn cước công dân 12 chữ số.") scalar CitizenIdNumber extends string;
@pattern("^[0-9]{10}([0-9]{3})?$") @doc("Mã số thuế 10 hoặc 13 chữ số, không có dấu gạch.") scalar TaxCode extends string;
alias TaxType = "CaNhan" | "HoKinhDoanh" | "DoanhNghiep";
model StoreAddressInput {
  provinceCode: Account.ProvinceCode;
  @doc("Xã/phường/đặc khu phải thuộc tỉnh đã chọn; sai trả 400 INVALID_ADDRESS_LOCATION.") wardCode: Account.WardCode;
  @minLength(1) @maxLength(255) @pattern("\\S") detail: string;
}
model StoreProfileInput {
  @minLength(1) @maxLength(100) @pattern("\\S") name: string;
  @maxLength(2000) description?: string | null;
  imageUrl?: StoreMediaUrl | null;
  phone: StorePhone;
  address: StoreAddressInput;
}
@doc("Hồ sơ chủ cửa hàng (thuế, CCCD hai mặt) lưu ở cấp người bán, dùng chung mọi cửa hàng. companyName bắt buộc khi taxType là DoanhNghiep; taxCode bắt buộc trừ CaNhan. Sai ràng buộc liên trường trả 400 VALIDATION_ERROR. Ảnh CCCD tải qua POST /api/v1/uploads/signature với purpose identity (Cloudinary authenticated); phần chữ ký s--…-- trong URL Cloudinary được bỏ trước khi lưu.")
model OwnerProfileInput {
  taxType: TaxType;
  @minLength(1) @maxLength(255) @pattern("\\S") companyName?: string | null;
  taxCode?: TaxCode | null;
  idNumber: CitizenIdNumber;
  idFrontUrl: StoreMediaUrl;
  idBackUrl: StoreMediaUrl;
}
@doc("S-003, đặc tả 1.75: đăng ký cửa hàng mới. owner bắt buộc khi người bán chưa lưu hồ sơ chủ (400 OWNER_PROFILE_REQUIRED); gửi kèm owner thì ghi đè hồ sơ chủ đã lưu.")
model StoreRegistration {
  store: StoreProfileInput;
  owner?: OwnerProfileInput;
}
model StoreCreated { @statusCode statusCode: 201; @body body: StoreDetails; }
@doc("Hồ sơ chủ cửa hàng của chính người bán. Số CCCD chỉ trả dạng che, không bao giờ trả số đầy đủ.")
model OwnerProfile {
  @doc("Đã có đủ loại thuế, số CCCD và ảnh hai mặt; cửa hàng mới có thể dùng hồ sơ đã lưu.") completed: boolean;
  @doc("Hồ sơ đã đủ và người bán có cửa hàng DaXacMinh: không được sửa (409 OWNER_PROFILE_LOCKED).") locked: boolean;
  taxType: TaxType | null;
  companyName: string | null;
  taxCode: string | null;
  @doc("Số CCCD che, chỉ hiện 4 số cuối, ví dụ ********7890; null khi chưa lưu.") idNumberMasked: string | null;
  @doc("Ảnh mặt trước CCCD. Ảnh Cloudinary riêng tư (authenticated) được trả kèm chữ ký URL để chính người bán xem; gửi lại URL có chữ ký vẫn hợp lệ, API lưu URL gốc không chữ ký.") idFrontUrl: string | null;
  @doc("Ảnh mặt sau CCCD; cùng quy tắc với idFrontUrl.") idBackUrl: string | null;
}
@route("/api/v1/seller/owner-profile")
@useAuth(BearerAuth)
interface SellerOwnerProfile {
  @get getOwnerProfile(): OwnerProfile | Account.PrivateErrors;
  @doc("Ghi đè hồ sơ chủ, dùng khi cập nhật sau khi bị từ chối. 409 OWNER_PROFILE_LOCKED khi hồ sơ đã khóa; 409 OWNER_ID_TAKEN/TAX_CODE_TAKEN khi số CCCD/mã số thuế thuộc người bán khác.")
  @put updateOwnerProfile(@body body: OwnerProfileInput): OwnerProfile | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
alias StoreMutationErrors = Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
@route("/api/v1/seller/stores")
@useAuth(BearerAuth)
interface SellerStores {
  @get list(): StoreList | Account.PrivateErrors;
  @doc("S-003, đặc tả 1.75: người bán tạo cửa hàng và gửi duyệt ngay (verificationStatus ChoDuyet, trangThai HoatDong). Tối đa 3 cửa hàng mỗi người bán, tính mọi trạng thái (409 STORE_LIMIT_REACHED). Hồ sơ chủ: 400 OWNER_PROFILE_REQUIRED, 409 OWNER_PROFILE_LOCKED/OWNER_ID_TAKEN/TAX_CODE_TAKEN. Nhân viên có quyền duyệt nhận thông báo trong cùng giao dịch. Cửa hàng chưa công khai và chưa bán được tới khi DaXacMinh.")
  @post create(@body body: StoreRegistration): StoreCreated | StoreMutationErrors;
  @get @route("/{storeId}") getStore(@path storeId: Account.AddressId): StoreDetails | Account.Failure<400> | Account.PrivateErrors;
  @patch @route("/{storeId}") updateStore(@path storeId: Account.AddressId, @body body: StoreUpdate): StoreDetails | StoreMutationErrors;
  @doc("Đổi tên/SĐT/địa chỉ. Cửa hàng DaXacMinh: tạo yêu cầu chờ sàn duyệt (thay yêu cầu đang chờ trước đó), cửa hàng vẫn bán với thông tin cũ, nhân viên có quyền duyệt nhận thông báo. Cửa hàng ChuaNop/TuChoi: áp dụng ngay (cả hồ sơ được duyệt khi gửi). ChoDuyet hoặc BiKhoa: 409.")
  @post @route("/{storeId}/info-change") requestInfoChange(@path storeId: Account.AddressId, @body body: StoreInfoChangeInput): StoreDetails | StoreMutationErrors;
  @doc("Hủy yêu cầu đổi thông tin đang chờ duyệt; không có yêu cầu đang chờ thì 409.")
  @delete @route("/{storeId}/info-change") cancelInfoChange(@path storeId: Account.AddressId): StoreDetails | StoreMutationErrors;
  @get @route("/{storeId}/appearance") getAppearance(@path storeId: Account.AddressId): StoreAppearance | Account.Failure<400> | Account.PrivateErrors;
  @patch @route("/{storeId}/appearance") updateAppearance(@path storeId: Account.AddressId, @body body: StoreAppearanceUpdate): StoreAppearance | StoreMutationErrors;
  @patch @route("/{storeId}/appearance/categories") updateCategories(@path storeId: Account.AddressId, @body body: StoreCategories): StoreCategories | StoreMutationErrors;
  @doc("S-009: người bán tạm đóng gian hàng của mình (R-07): HoatDong → TamDong. Trong cùng giao dịch hủy các đơn shop ChoXacNhan và DangChuanBi của gian hàng, hoàn toàn bộ phần đã thu vào Ví Anhà của người mua (R-15, R-20); đơn DangGiao tiếp tục. Gian hàng TamDong bị ẩn khỏi khám phá (404, R-23). Gọi lặp khi đã TamDong trả 200, không có tác dụng phụ. Gian hàng BiKhoa trả 409.")
  @post @route("/{storeId}/pause") pauseStore(@path storeId: Account.AddressId): StoreDetails | StoreMutationErrors;
  @doc("S-009: người bán mở lại gian hàng do mình tạm đóng (R-07): TamDong → HoatDong. Gọi lặp khi đã HoatDong trả 200. Gian hàng BiKhoa do Admin khóa chỉ Admin gỡ (A-007) nên trả 409; sau khi Admin gỡ khóa, gian hàng về TamDong và người bán mở lại bằng thao tác này.")
  @post @route("/{storeId}/resume") resumeStore(@path storeId: Account.AddressId): StoreDetails | StoreMutationErrors;
}
