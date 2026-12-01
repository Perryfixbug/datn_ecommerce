import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
using TypeSpec.Http;

@doc("Ví Anhà người mua, chỉ đọc trong bản dev (C-060, R-09, R-15). Kích hoạt, liên kết ngân hàng, nạp, rút, PIN và khóa ví nằm ngoài phạm vi.")
namespace Furniture.Shop.ShopWallet;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;

// Số tiền VND nguyên không âm, dùng chung với hợp đồng đơn hàng.
alias Amount = Furniture.Shop.OrderCommon.Vnd;

@doc("Số tiền VND nguyên có dấu: dương là ghi có vào ví, âm là ghi nợ.")
@pattern("^-?(0|[1-9][0-9]{0,14})$")
scalar SignedAmount extends string;

@doc("Loại giao dịch ví người mua trong bản dev: ThanhToan là ghi nợ khi trả toàn bộ checkout bằng ví; HoanTien là ghi có khi hoàn tiền đơn shop (mọi phương thức, R-15).")
union BuyerTransactionType {
  ThanhToan: "ThanhToan",
  HoanTien: "HoanTien",
}

union TransactionStatus {
  DangXuLy: "DangXuLy",
  ThanhCong: "ThanhCong",
  ThatBai: "ThatBai",
}

model BuyerWalletSummary {
  @doc("Số dư khả dụng; 0 khi người mua chưa có bản ghi ví (R-22).")
  available: Amount;
  @doc("HoatDong hoặc BiKhoa. Ví bị khóa không được dùng thanh toán.")
  status: "HoatDong" | "BiKhoa";
}

model BuyerWalletTransaction {
  transactionId: Id;
  @doc("Mã giao dịch hiển thị; null nếu chưa cấp.")
  code: string | null;
  type: BuyerTransactionType;
  amount: SignedAmount;
  status: TransactionStatus;
  createdAt: Common.VietnamDateTime;
  completedAt: Common.VietnamDateTime | null;
  @doc("Đơn chính liên quan.")
  orderId: Id | null;
  orderCode: string | null;
  @doc("Gian hàng của đơn shop với giao dịch HoanTien; null với ThanhToan.")
  storeId: Id | null;
  storeName: string | null;
  storeOrderCode: string | null;
  note: string | null;
}

@route("/api/v1/wallet")
@useAuth(BearerAuth)
interface BuyerWallet {
  @doc("C-060: số dư và trạng thái Ví Anhà của người mua trong phiên. Chưa có ví thì trả 200 với available = 0, không trả 404 (R-22).")
  @get getSummary(): BuyerWalletSummary | Account.PrivateErrors;

  @doc("C-060: lịch sử giao dịch, mới nhất trước (createdAt giảm dần, rồi transactionId giảm dần).")
  @get @route("/transactions") listTransactions(
    @query @maxLength(512) cursor?: string,
    @doc("Mặc định 20, tối đa 100.") @query @minValue(1) @maxValue(100) limit?: int32,
    @query type?: BuyerTransactionType,
    @doc("Ngày bắt đầu, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") from?: Common.VietnamDate,
    @doc("Ngày kết thúc, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") to?: Common.VietnamDate,
  ): Common.ListResponse<BuyerWalletTransaction> | Account.PrivateErrors | Account.Failure<400>;
}
