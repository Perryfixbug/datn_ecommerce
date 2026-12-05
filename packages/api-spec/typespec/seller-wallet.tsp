import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
import "./shop-wallet.tsp";
using TypeSpec.Http;

@doc("Ví Anhà người bán (S-064, R-09): số dư, tiền tạm giữ, lịch sử đối soát, mã PIN và rút tiền giả lập. Quên PIN khôi phục qua mã email. Liên kết ngân hàng cố định và khóa ví do người dùng nằm ngoài phạm vi dev.")
namespace Furniture.Shop.SellerWallets;
alias Account = Furniture.Shop.BuyerAccount;
alias Wallet = Furniture.Shop.ShopWallet;
alias Id = Account.AddressId;

// Số tiền VND nguyên không âm, dùng chung với hợp đồng đơn hàng.
alias Amount = Furniture.Shop.OrderCommon.Vnd;

@doc("Số tiền VND nguyên có dấu: dương là ghi có vào ví, âm là ghi nợ.")
@pattern("^-?(0|[1-9][0-9]{0,14})$")
scalar SignedAmount extends string;

@doc("NhanTien: giải ngân đơn shop khi đơn chuyển DaNhan (ghi có), số tiền đã trừ phí sàn; không có giao dịch phí sàn riêng (R-22). Mỗi đơn shop có tối đa một giao dịch NhanTien. Rut: rút tiền về ngân hàng (ghi nợ).")
union SellerTransactionType {
  NhanTien: "NhanTien",
  Rut: "Rut",
}

union SellerTransactionStatus {
  DangXuLy: "DangXuLy",
  ThanhCong: "ThanhCong",
  ThatBai: "ThatBai",
}

model SellerWalletSummary {
  @doc("Số dư khả dụng của ví tài khoản người bán; 0 khi chưa có bản ghi ví (R-22).")
  available: Amount;
  @doc("Tiền tạm giữ: tổng tiền hàng ròng (sau giảm giá voucher, không gồm phí giao) của các đơn shop thuộc mọi gian hàng của người bán đã thanh toán (VNPay/Ví thành công, COD từ khi DaGiao) nhưng chưa giải ngân và chưa DaHuy/DaHoanTien (R-22). Không nằm trong available và không rút được.")
  held: Amount;
  status: "HoatDong" | "BiKhoa";
  ...Wallet.WalletPinState;
}

model SellerWalletTransaction {
  transactionId: Id;
  code: string | null;
  type: SellerTransactionType;
  amount: SignedAmount;
  status: SellerTransactionStatus;
  createdAt: Common.VietnamDateTime;
  completedAt: Common.VietnamDateTime | null;
  @doc("Gian hàng của đơn shop với NhanTien; null với Rut.")
  storeId: Id | null;
  storeName: string | null;
  orderId: Id | null;
  storeOrderCode: string | null;
  note: string | null;
  @doc("Thông tin chuyển khoản với giao dịch Rut; null với NhanTien.")
  payout: Wallet.PayoutInfo | null;
}

// 409: WALLET_LOCKED, WALLET_PIN_REQUIRED, WALLET_PIN_LOCKED, WALLET_INSUFFICIENT;
// 400 WALLET_PIN_INVALID: mã PIN không đúng (như ví người mua).
@route("/api/v1/seller/wallet")
@useAuth(BearerAuth)
interface SellerWallet {
  @doc("S-064: số dư khả dụng, tiền tạm giữ, trạng thái ví và mã PIN của người bán trong phiên. Chưa có ví thì trả 200 với available = 0 (R-22).")
  @get getSummary(): SellerWalletSummary | Account.PrivateErrors;

  @doc("S-064: lịch sử đối soát, mới nhất trước (createdAt giảm dần, rồi transactionId giảm dần).")
  @get @route("/transactions") listTransactions(
    @query @maxLength(512) cursor?: string,
    @doc("Mặc định 20, tối đa 100.") @query @minValue(1) @maxValue(100) limit?: int32,
    @doc("Chỉ giao dịch của gian hàng này (không gồm Rut); gian hàng phải thuộc người bán.") @query storeId?: Id,
    @query type?: SellerTransactionType,
    @doc("Ngày bắt đầu, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") from?: Common.VietnamDate,
    @doc("Ngày kết thúc, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") to?: Common.VietnamDate,
  ): Common.ListResponse<SellerWalletTransaction> | Account.PrivateErrors | Account.Failure<400>;

  @doc("Đặt hoặc đổi mã PIN ví người bán. Tạo bản ghi ví nếu chưa có.")
  @put @route("/pin") setPin(@body body: Wallet.WalletPinInput): Account.NoContent | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;

  @doc("Quên mã PIN: gửi mã xác nhận 6 số tới email tài khoản người bán. Tối đa 1 lần mỗi phút (429); 503 khi chưa cấu hình gửi email.")
  @post @route("/pin/recovery") requestPinRecovery(): Wallet.PinRecoveryAccepted | Account.Failure<429> | Account.Failure<503> | Account.PrivateErrors;

  @doc("Đặt mã PIN mới bằng mã xác nhận email. Mã sai hoặc hết hạn trả 400 INVALID_RECOVERY_CODE.")
  @post @route("/pin/reset") resetPin(@body body: Wallet.WalletPinResetInput): Account.NoContent | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;

  @doc("Rút số dư khả dụng về tài khoản ngân hàng, xác thực bằng mã PIN. Tiền tạm giữ không rút được. Bản dev giả lập chuyển khoản thành công tức thì.")
  @post @route("/withdrawals") withdraw(@body body: Wallet.WithdrawalInput): Wallet.WithdrawalCreated | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
