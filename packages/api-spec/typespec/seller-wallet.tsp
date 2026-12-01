import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
using TypeSpec.Http;

@doc("Ví Anhà người bán, chỉ đọc (S-064, R-09). Kích hoạt, liên kết ngân hàng, nạp, rút, PIN và khóa ví nằm ngoài phạm vi dev.")
namespace Furniture.Shop.SellerWallets;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;

// Số tiền VND nguyên không âm, dùng chung với hợp đồng đơn hàng.
alias Amount = Furniture.Shop.OrderCommon.Vnd;

@doc("Số tiền VND nguyên có dấu: dương là ghi có vào ví, âm là ghi nợ.")
@pattern("^-?(0|[1-9][0-9]{0,14})$")
scalar SignedAmount extends string;

@doc("NhanTien: giải ngân đơn shop khi đơn chuyển DaNhan (ghi có), số tiền đã trừ phí sàn; không có giao dịch phí sàn riêng (R-22). Mỗi đơn shop có tối đa một giao dịch NhanTien.")
union SellerTransactionType {
  NhanTien: "NhanTien",
}

union SellerTransactionStatus {
  DangXuLy: "DangXuLy",
  ThanhCong: "ThanhCong",
  ThatBai: "ThatBai",
}

model SellerWalletSummary {
  @doc("Số dư khả dụng của ví tài khoản người bán; 0 khi chưa có bản ghi ví (R-22).")
  available: Amount;
  @doc("Tiền tạm giữ: tổng tiền hàng ròng (sau giảm giá voucher, không gồm phí giao) của các đơn shop thuộc mọi gian hàng của người bán đã thanh toán (VNPay/Ví thành công, COD từ khi DaGiao) nhưng chưa giải ngân và chưa DaHuy/DaHoanTien (R-22). Không nằm trong available.")
  held: Amount;
  status: "HoatDong" | "BiKhoa";
}

model SellerWalletTransaction {
  transactionId: Id;
  code: string | null;
  type: SellerTransactionType;
  amount: SignedAmount;
  status: SellerTransactionStatus;
  createdAt: Common.VietnamDateTime;
  completedAt: Common.VietnamDateTime | null;
  storeId: Id;
  storeName: string;
  orderId: Id;
  storeOrderCode: string | null;
  note: string | null;
}

@route("/api/v1/seller/wallet")
@useAuth(BearerAuth)
interface SellerWallet {
  @doc("S-064: số dư khả dụng, tiền tạm giữ và trạng thái ví của người bán trong phiên. Chưa có ví thì trả 200 với available = 0 (R-22).")
  @get getSummary(): SellerWalletSummary | Account.PrivateErrors;

  @doc("S-064: lịch sử đối soát, mới nhất trước (createdAt giảm dần, rồi transactionId giảm dần).")
  @get @route("/transactions") listTransactions(
    @query @maxLength(512) cursor?: string,
    @doc("Mặc định 20, tối đa 100.") @query @minValue(1) @maxValue(100) limit?: int32,
    @doc("Chỉ giao dịch của gian hàng này; gian hàng phải thuộc người bán.") @query storeId?: Id,
    @query type?: SellerTransactionType,
    @doc("Ngày bắt đầu, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") from?: Common.VietnamDate,
    @doc("Ngày kết thúc, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") to?: Common.VietnamDate,
  ): Common.ListResponse<SellerWalletTransaction> | Account.PrivateErrors | Account.Failure<400>;
}
