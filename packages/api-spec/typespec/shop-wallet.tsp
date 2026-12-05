import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
import "./shop-checkout.tsp";
using TypeSpec.Http;

@doc("Ví Anhà người mua (C-060, R-09, R-15): số dư, lịch sử, mã PIN, nạp qua VNPay sandbox và rút tiền giả lập. Quên PIN khôi phục qua mã email. Liên kết ngân hàng cố định và khóa ví do người dùng nằm ngoài phạm vi.")
namespace Furniture.Shop.ShopWallet;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;

// Số tiền VND nguyên không âm, dùng chung với hợp đồng đơn hàng.
alias Amount = Furniture.Shop.OrderCommon.Vnd;

@doc("Số tiền VND nguyên có dấu: dương là ghi có vào ví, âm là ghi nợ.")
@pattern("^-?(0|[1-9][0-9]{0,14})$")
scalar SignedAmount extends string;

@doc("Loại giao dịch ví người mua: Nap là ghi có khi nạp qua VNPay; Rut là ghi nợ khi rút về ngân hàng; ThanhToan là ghi nợ khi trả toàn bộ checkout bằng ví; HoanTien là ghi có khi hoàn tiền đơn shop (mọi phương thức, R-15).")
union BuyerTransactionType {
  Nap: "Nap",
  Rut: "Rut",
  ThanhToan: "ThanhToan",
  HoanTien: "HoanTien",
}

union TransactionStatus {
  DangXuLy: "DangXuLy",
  ThanhCong: "ThanhCong",
  ThatBai: "ThatBai",
}

// ---------- Dùng chung cho ví người mua và người bán ----------

@doc("Mã PIN ví gồm đúng 6 chữ số.")
@pattern("^[0-9]{6}$")
scalar WalletPin extends string;

@doc("Số tài khoản ngân hàng nhận, 6–19 chữ số.")
@pattern("^[0-9]{6,19}$")
scalar BankAccountNumber extends string;

@doc("Tên chủ tài khoản: chữ cái (gồm tiếng Việt) và khoảng trắng; server lưu dạng chữ in hoa.")
@pattern("^[A-Za-zÀ-ỹ ]{2,100}$")
@minLength(2)
@maxLength(100)
scalar BankAccountName extends string;

@doc("Tên ngân hàng nhận do người dùng chọn.")
@minLength(2)
@maxLength(100)
scalar BankName extends string;

@doc("Đặt mã PIN lần đầu (không gửi currentPin) hoặc đổi mã PIN (bắt buộc currentPin). Nhập sai currentPin được tính vào số lần sai; sai 5 lần liên tiếp thì khóa thao tác cần PIN trong 30 phút.")
model WalletPinInput {
  pin: WalletPin;
  currentPin?: WalletPin;
}

@doc("Đặt mã PIN mới bằng mã xác nhận 6 số đã gửi tới email tài khoản (hiệu lực 10 phút, sai 5 lần thì mã bị hủy). Thành công thì gỡ khóa do nhập sai PIN.")
model WalletPinResetInput {
  @pattern("^[0-9]{6}$") code: string;
  pin: WalletPin;
}

model PinRecoveryAccepted {
  @statusCode statusCode: 202;
}

@doc("Tài khoản ngân hàng nhận tiền rút; nhập lại mỗi lần rút.")
model PayoutAccount {
  bankName: BankName;
  accountNumber: BankAccountNumber;
  accountName: BankAccountName;
}

@doc("Yêu cầu rút tiền: tối thiểu 10.000đ và không vượt quá số dư khả dụng; xác thực bằng mã PIN ví.")
model WithdrawalInput {
  amount: Amount;
  ...PayoutAccount;
  pin: WalletPin;
}

@doc("Thông tin chuyển khoản của giao dịch rút. Số tài khoản chỉ giữ 4 số cuối.")
model PayoutInfo {
  bankName: string;
  accountLast4: string;
  accountName: string;
  @doc("Nội dung chuyển khoản ghi trên giao dịch ngân hàng.")
  transferNote: string | null;
  @doc("Mã tham chiếu ngân hàng; bản dev là mã giả lập bắt đầu bằng SIM.")
  reference: string | null;
}

@doc("Trạng thái mã PIN ví.")
model WalletPinState {
  @doc("Đã đặt mã PIN chưa. Chưa đặt thì không rút được tiền.")
  pinSet: boolean;
  @doc("Thời điểm hết khóa do nhập sai PIN 5 lần; null khi không bị khóa.")
  pinLockedUntil: Common.VietnamDateTime | null;
  @doc("Tài khoản nhận của lần rút gần nhất để điền sẵn form; null khi chưa rút lần nào.")
  lastPayout: PayoutAccount | null;
}

@doc("Kết quả rút tiền. Bản dev giả lập chuyển khoản tự động: giao dịch ThanhCong ngay, không có tiền thật được chuyển.")
model WithdrawalResult {
  transactionId: Id;
  code: string;
  amount: Amount;
  status: TransactionStatus;
  createdAt: Common.VietnamDateTime;
  completedAt: Common.VietnamDateTime | null;
  @doc("Số dư khả dụng sau khi rút.")
  available: Amount;
  payout: PayoutInfo;
}

model WithdrawalCreated {
  @statusCode statusCode: 201;
  @body body: WithdrawalResult;
}

// ---------- Ví người mua ----------

model BuyerWalletSummary {
  @doc("Số dư khả dụng; 0 khi người mua chưa có bản ghi ví (R-22).")
  available: Amount;
  @doc("HoatDong hoặc BiKhoa. Ví bị khóa không được dùng thanh toán, nạp hay rút.")
  status: "HoatDong" | "BiKhoa";
  ...WalletPinState;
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
  @doc("Đơn chính liên quan; null với Nap và Rut.")
  orderId: Id | null;
  orderCode: string | null;
  @doc("Gian hàng của đơn shop với giao dịch HoanTien; null với loại khác.")
  storeId: Id | null;
  storeName: string | null;
  storeOrderCode: string | null;
  note: string | null;
  @doc("Thông tin chuyển khoản với giao dịch Rut; null với loại khác.")
  payout: PayoutInfo | null;
}

@doc("Nạp tiền vào ví qua VNPay sandbox: từ 10.000đ đến 50.000.000đ mỗi lần.")
model TopUpInput {
  amount: Amount;
}

@doc("Phiên nạp tiền đã tạo; client chuyển hướng tới paymentUrl. Hết hạn sau 15 phút, quá hạn chưa thanh toán thì giao dịch chuyển ThatBai.")
model TopUpCreated {
  @statusCode statusCode: 201;
  @body body: {
    transactionId: Id;
    code: string;
    amount: Amount;
    paymentUrl: url;
    expiresAt: Common.VietnamDateTime;
  };
}

@doc("Kết quả nạp tiền sau khi VNPay chuyển người mua về storefront. Trạng thái lấy từ dữ liệu backend đã ghi nhận.")
model TopUpResult {
  transactionId: Id;
  code: string;
  amount: Amount;
  status: TransactionStatus;
  @doc("Số dư khả dụng hiện tại.")
  available: Amount;
  @doc("vnp_ResponseCode nhận được, chỉ để hiển thị.")
  responseCode: string;
}

// 409: WALLET_LOCKED (ví bị khóa), WALLET_PIN_REQUIRED (chưa đặt PIN), WALLET_PIN_LOCKED
// (sai PIN 5 lần, đang khóa 30 phút), WALLET_INSUFFICIENT (số dư không đủ để rút).
// 400 WALLET_PIN_INVALID: mã PIN không đúng, kèm số lần thử còn lại trong details.
@route("/api/v1/wallet")
@useAuth(BearerAuth)
interface BuyerWallet {
  @doc("C-060: số dư, trạng thái và mã PIN Ví Anhà của người mua trong phiên. Chưa có ví thì trả 200 với available = 0, không trả 404 (R-22).")
  @get getSummary(): BuyerWalletSummary | Account.PrivateErrors;

  @doc("C-060: lịch sử giao dịch, mới nhất trước (createdAt giảm dần, rồi transactionId giảm dần).")
  @get @route("/transactions") listTransactions(
    @query @maxLength(512) cursor?: string,
    @doc("Mặc định 20, tối đa 100.") @query @minValue(1) @maxValue(100) limit?: int32,
    @query type?: BuyerTransactionType,
    @doc("Ngày bắt đầu, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") from?: Common.VietnamDate,
    @doc("Ngày kết thúc, bao gồm, YYYY-MM-DD theo Asia/Ho_Chi_Minh.") @query @pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$") to?: Common.VietnamDate,
  ): Common.ListResponse<BuyerWalletTransaction> | Account.PrivateErrors | Account.Failure<400>;

  @doc("Đặt hoặc đổi mã PIN ví. Tạo bản ghi ví nếu chưa có.")
  @put @route("/pin") setPin(@body body: WalletPinInput): Account.NoContent | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;

  @doc("Quên mã PIN: gửi mã xác nhận 6 số tới email tài khoản trong phiên. Tối đa 1 lần mỗi phút (429 TOO_MANY_REQUESTS); 503 RECOVERY_UNAVAILABLE khi chưa cấu hình gửi email.")
  @post @route("/pin/recovery") requestPinRecovery(): PinRecoveryAccepted | Account.Failure<429> | Account.Failure<503> | Account.PrivateErrors;

  @doc("Đặt mã PIN mới bằng mã xác nhận email. Mã sai hoặc hết hạn trả 400 INVALID_RECOVERY_CODE.")
  @post @route("/pin/reset") resetPin(@body body: WalletPinResetInput): Account.NoContent | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;

  @doc("Tạo phiên nạp tiền VNPay sandbox (giao dịch Nap DangXuLy). 503 PAYMENT_UNAVAILABLE khi chưa cấu hình VNPay.")
  @post @route("/top-ups") createTopUp(@body body: TopUpInput): TopUpCreated | Account.Failure<400> | Account.Failure<409> | Account.Failure<503> | Account.PrivateErrors;

  @doc("Xác minh tham số VNPay ở Return URL của phiên nạp tiền; áp kết quả idempotent như IPN khi IPN chưa tới.")
  @get @route("/top-ups/vnpay-return") verifyTopUpReturn(...Furniture.Shop.ShopCheckout.VnpayParams): TopUpResult | Account.Failure<400> | Account.PrivateErrors;

  @doc("Rút tiền về tài khoản ngân hàng, xác thực bằng mã PIN. Trừ số dư ngay; bản dev giả lập chuyển khoản thành công tức thì.")
  @post @route("/withdrawals") withdraw(@body body: WithdrawalInput): WithdrawalCreated | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
