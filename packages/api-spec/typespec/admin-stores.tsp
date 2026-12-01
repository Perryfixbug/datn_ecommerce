import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminStores;
@pattern("^[1-9][0-9]{0,18}$")
scalar StoreId extends string;
alias StoreStatus = "HoatDong" | "TamDong" | "BiKhoa";
alias VerificationStatus = "ChuaNop" | "ChoDuyet" | "DaXacMinh" | "TuChoi";
model StoreQuery {
  @query cursor?: StoreId;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query @minLength(1) @maxLength(100) search?: string;
  @query status?: StoreStatus;
  @query verificationStatus?: VerificationStatus;
}
model StoreReason {
  @minLength(1) @maxLength(500) @pattern("\\S") reason: string;
}
model StoreSummary {
  storeId: StoreId;
  code: string | null;
  name: string;
  image: string | null;
  province: string;
  ward: string;
  status: StoreStatus;
  sellerId: StoreId;
  sellerName: string;
  verificationStatus: VerificationStatus;
  createdAt: utcDateTime;
}
model StoreDetail extends StoreSummary {
  description: string | null;
  address: string;
  phone: string;
  openedOn: plainDate;
  updatedAt: utcDateTime;
  verification: {
    taxType: string | null;
    companyName: string | null;
    taxCode: string | null;
    @doc("Số CCCD của người bán đã che, chỉ hiện 4 số cuối; null khi chưa lưu. API không bao giờ trả số đầy đủ.") idNumberMasked: string | null;
    @doc("Ảnh mặt trước CCCD; chỉ trả cho nhân viên có quyền stores.review (QuanTriVien, KiemDuyetVien), người khác nhận null. Ảnh Cloudinary riêng tư (authenticated) được trả kèm chữ ký URL.") idFrontUrl: string | null;
    @doc("Ảnh mặt sau CCCD; cùng quy tắc với idFrontUrl.") idBackUrl: string | null;
    rejectionReason: string | null;
    submittedAt: utcDateTime | null;
    reviewedAt: utcDateTime | null;
  };
}
model StoreMutation {
  storeId: StoreId;
  sellerId: StoreId;
  status: StoreStatus;
  verificationStatus: VerificationStatus;
  updatedAt: utcDateTime;
}
model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;
@route("/api/v1/admin/stores")
@useAuth(BearerAuth)
interface Stores {
  @get listAdminStores(...StoreQuery): Common.ListResponse<StoreSummary> | Failures;
  @get @route("/{storeId}") getAdminStore(@path storeId: StoreId): StoreDetail | Failures;
  @post @route("/{storeId}/approval") approveAdminStore(@path storeId: StoreId): StoreMutation | Failures;
  @post @route("/{storeId}/rejection") rejectAdminStore(@path storeId: StoreId, @body body: StoreReason): StoreMutation | Failures;
  @doc("A-006: HoatDong/TamDong → BiKhoa, bắt buộc lý do. Trong cùng giao dịch hủy các đơn shop ChoXacNhan và DangChuanBi của gian hàng, hoàn toàn bộ phần đã thu vào Ví Anhà của người mua (R-15, R-20); đơn DangGiao tiếp tục. Người bán không tự mở lại gian hàng BiKhoa (R-07).")
  @post @route("/{storeId}/lock") lockAdminStore(@path storeId: StoreId, @body body: StoreReason): StoreMutation | Failures;
  @doc("A-007: BiKhoa → TamDong; người bán tự mở lại bằng POST /api/v1/seller/stores/{storeId}/resume (R-07).")
  @post @route("/{storeId}/unlock") unlockAdminStore(@path storeId: StoreId): StoreMutation | Failures;
}
