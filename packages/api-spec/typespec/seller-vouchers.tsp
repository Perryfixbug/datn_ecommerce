import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
using TypeSpec.Http;

@doc("Voucher shop theo gian hàng (S-052, S-054, R-16, R-21). Chưa có voucher sàn. Voucher không sửa sau khi tạo; muốn đổi thì kết thúc (S-054) và tạo mới (S-053 bỏ khỏi thiết kế theo R-21).")
namespace Furniture.Shop.SellerVouchers;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Errors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;

// Số tiền VND nguyên không âm, dùng chung với hợp đồng đơn hàng.
alias Amount = Furniture.Shop.OrderCommon.Vnd;

@doc("Mã voucher chữ hoa và số, 3–30 ký tự, duy nhất trong từng gian hàng (R-21); hai gian hàng được dùng cùng mã. DB cần bỏ unique toàn sàn uq_voucher_code, giữ unique (idCuaHang, code).")
@pattern("^[A-Z0-9]{3,30}$")
scalar VoucherCode extends string;

@doc("Giá trị giảm dạng chuỗi số nguyên dương. SoTien: số đồng; PhanTram: 1–100.")
@pattern("^[1-9][0-9]{0,14}$")
scalar DiscountValue extends string;

union DiscountType {
  SoTien: "SoTien",
  PhanTram: "PhanTram",
}

@doc("Trạng thái tính tại thời điểm đọc: SapDienRa trước startsAt; DangDienRa trong thời gian hiệu lực và còn lượt; HetLuot khi usedCount = usageLimit; DaKetThuc sau endsAt hoặc đã kết thúc sớm (S-054).")
union VoucherStatus {
  SapDienRa: "SapDienRa",
  DangDienRa: "DangDienRa",
  HetLuot: "HetLuot",
  DaKetThuc: "DaKetThuc",
}

model VoucherInput {
  @minLength(1) @maxLength(100) @pattern("\\S") name: string;
  code: VoucherCode;
  discountType: DiscountType;
  discountValue: DiscountValue;
  @doc("Mức giảm tối đa. Bắt buộc khi PhanTram; phải là null hoặc vắng mặt khi SoTien.")
  maxDiscount?: Amount | null;
  @doc("Giá trị tiền hàng tối thiểu của đơn shop sau giá sỉ, chưa gồm phí giao. Mặc định 0.")
  minOrderValue?: Amount;
  @doc("Tổng lượt sử dụng toàn voucher. Mỗi người mua dùng tối đa một lượt.")
  @minValue(1) @maxValue(1000000) usageLimit: int32;
  startsAt: Common.VietnamDateTime;
  @doc("Phải sau startsAt.")
  endsAt: Common.VietnamDateTime;
}

model Voucher {
  voucherId: Id;
  storeId: Id;
  name: string;
  code: string;
  discountType: DiscountType;
  discountValue: DiscountValue;
  maxDiscount: Amount | null;
  minOrderValue: Amount;
  usageLimit: int32;
  @doc("Số đơn shop đã đặt có áp voucher và chưa bị hủy do thanh toán VNPay thất bại/hết hạn.")
  usedCount: int32;
  startsAt: Common.VietnamDateTime;
  endsAt: Common.VietnamDateTime;
  status: VoucherStatus;
  createdAt: Common.VietnamDateTime;
  updatedAt: Common.VietnamDateTime;
}
model VoucherCreated { @statusCode statusCode: 201; @body body: Voucher; }

@route("/api/v1/seller/stores/{storeId}/vouchers")
@useAuth(BearerAuth)
interface StoreVouchers {
  @doc("Danh sách voucher của gian hàng, mới tạo trước (createdAt giảm dần, rồi voucherId giảm dần).")
  @get list(
    @path storeId: Id,
    @query @maxLength(512) cursor?: string,
    @doc("Mặc định 20, tối đa 100.") @query @minValue(1) @maxValue(100) limit?: int32,
    @query status?: VoucherStatus,
    @doc("Tìm theo tên hoặc mã, không phân biệt hoa thường.") @query @maxLength(100) search?: string,
  ): Common.ListResponse<Voucher> | Errors;

  @doc("S-052: tạo voucher. Mã trùng với voucher khác của cùng gian hàng trả 409; trùng mã với gian hàng khác được phép (R-21).")
  @post create(@path storeId: Id, @body body: VoucherInput): VoucherCreated | Errors;

  @doc("Chi tiết voucher (chỉ đọc; voucher không sửa sau khi tạo, R-21).")
  @get @route("/{voucherId}") getVoucher(@path storeId: Id, @path voucherId: Id): Voucher | Errors;

  @doc("S-054: kết thúc sớm; voucher không áp cho checkout mới. Gọi lại trên voucher đã kết thúc trả trạng thái hiện tại. Muốn đổi điều kiện thì kết thúc rồi tạo voucher mới (R-21).")
  @post @route("/{voucherId}/end") end(@path storeId: Id, @path voucherId: Id): Voucher | Errors;
}
