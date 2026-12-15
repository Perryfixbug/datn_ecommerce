import "@typespec/http";
import "./buyer-account.tsp";
import "./order-common.tsp";
import "@typespec/openapi3";
using TypeSpec.Http;
using TypeSpec.OpenAPI;

@doc("Checkout người mua: báo giá, địa chỉ, voucher shop, đặt đơn và callback VNPay (C-030–C-037, R-03, R-09, R-15, R-16).")
namespace Furniture.Shop.ShopCheckout;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Errors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;
// 503 SHIPPING_UNAVAILABLE: chưa tính được phí giao GHN (chưa cấu hình, GHN lỗi hoặc
// không khớp được địa chỉ); không có báo giá nên không đặt được, client báo thử lại.
alias QuoteErrors = Errors | Account.Failure<503>;

// Số tiền VND nguyên không âm, dùng chung với hợp đồng đơn hàng.
alias Amount = Furniture.Shop.OrderCommon.Vnd;

@doc("Định danh báo giá dạng chuỗi mờ do backend cấp. Mỗi response báo giá có thể trả checkoutId mới; client luôn dùng giá trị của báo giá gần nhất.")
@pattern("^[A-Za-z0-9_-]{1,256}$")
scalar CheckoutId extends string;

// Dùng chung với hợp đồng đơn hàng: COD (C-036), QR là VNPay sandbox (C-035), Vi là Ví Anhà (C-034).
alias PaymentMethod = Furniture.Shop.OrderCommon.PaymentMethod;

// Trạng thái thanh toán của đơn chính (DonHang.trangThai), dùng chung với hợp đồng đơn hàng.
alias PaymentStatus = Furniture.Shop.OrderCommon.PaymentStatus;

// ---------- Báo giá (C-030, C-031, C-033) ----------

@doc("Báo giá từ các dòng giỏ đã chọn (C-029). Lựa chọn dòng giữ ở client.")
model CartPreviewInput {
  @doc("ID dòng giỏ (ShopCart.CartLine.itemId), không trùng nhau.")
  @minItems(1)
  @maxItems(100)
  cartItemIds: Id[];

  @doc("Địa chỉ đã lưu thuộc người mua hiện tại; bỏ trống khi chưa chọn địa chỉ. Chưa có địa chỉ thì báo giá chỉ gồm tiền hàng và giảm giá, phí giao và tổng để trống (chưa tính) cho tới khi chọn địa chỉ.")
  addressId?: Id;
}

model BuyNowItem {
  productId: Id;
  variantId: Id;
  @minValue(1) @maxValue(2147483647) quantity: int32;
}

@doc("Báo giá mua ngay một biến thể (C-024), không đọc hay ghi giỏ hàng.")
model BuyNowPreviewInput {
  buyNow: BuyNowItem;

  @doc("Địa chỉ đã lưu thuộc người mua hiện tại; bỏ trống khi chưa chọn địa chỉ. Chưa có địa chỉ thì báo giá chỉ gồm tiền hàng và giảm giá, phí giao và tổng để trống (chưa tính) cho tới khi chọn địa chỉ.")
  addressId?: Id;
}

@doc("Nguồn báo giá: đúng một trong cartItemIds (giỏ) hoặc buyNow (mua ngay). Gửi cả hai hoặc không có trường nào trả 400.")
@oneOf
union PreviewInput {
  cart: CartPreviewInput,
  buyNow: BuyNowPreviewInput,
}

model AddressSelection {
  @doc("Địa chỉ đã lưu thuộc người mua hiện tại, gồm địa chỉ vừa tạo bằng POST /api/v1/me/addresses (C-032).")
  addressId: Id;
}

model VoucherApplication {
  @doc("Gian hàng có đơn shop trong báo giá.")
  storeId: Id;

  @doc("Mã voucher của gian hàng, không phân biệt hoa thường; backend chuẩn hóa thành chữ hoa.")
  @minLength(3)
  @maxLength(30)
  @pattern("^[A-Za-z0-9]+$")
  code: string;
}

@doc("Snapshot địa chỉ giao dùng cho báo giá; đơn lưu lại snapshot khi đặt.")
model QuoteAddress {
  addressId: Id;
  recipientName: string;
  phone: string;
  @doc("Địa chỉ đầy đủ để hiển thị.")
  address: string;
  provinceCode: Account.ProvinceCode;
  wardCode: Account.WardCode;
}

model QuoteLine {
  @doc("Dòng giỏ nguồn; null với báo giá mua ngay.")
  cartItemId: Id | null;
  productId: Id;
  variantId: Id;
  productName: string;
  variantName: string;
  imageUrl: string | null;
  @minValue(1) quantity: int32;
  @doc("Giá lẻ hiện tại của biến thể.")
  retailPrice: Amount;
  @doc("Đơn giá áp dụng sau giá sỉ theo số lượng của cùng biến thể (S-018); bằng retailPrice khi không khớp bậc sỉ.")
  unitPrice: Amount;
  wholesaleApplied: boolean;
  @doc("unitPrice × quantity.")
  lineTotal: Amount;
}

@doc("Voucher shop đang áp cho đơn shop. Mỗi đơn shop tối đa một voucher (R-16).")
model AppliedVoucher {
  voucherId: Id;
  code: string;
  name: string;
  discountType: "SoTien" | "PhanTram";
  @doc("SoTien: số đồng; PhanTram: số nguyên 1–100.")
  discountValue: string;
  maxDiscount: Amount | null;
  minOrderValue: Amount;
}

@doc("Nhóm theo gian hàng; khi đặt sẽ thành một đơn shop.")
model QuoteStoreGroup {
  storeId: Id;
  storeName: string;
  items: QuoteLine[];
  @doc("Tổng tiền hàng sau giá sỉ.")
  subtotal: Amount;
  @doc("Phí giao GHN của đơn shop (từ địa chỉ cửa hàng tới địa chỉ nhận, theo khối lượng/kích thước các biến thể). Không bị voucher trừ. null khi chưa chọn địa chỉ (chưa tính được).")
  shippingFee: Amount | null;
  voucher: AppliedVoucher | null;
  @doc("Giảm giá của voucher shop, tính trên subtotal, không vượt subtotal và maxDiscount.")
  discount: Amount;
  @doc("subtotal + shippingFee − discount. null khi chưa chọn địa chỉ (chưa có phí giao).")
  total: Amount | null;
}

@doc("Báo giá checkout. Không giữ tồn kho (R-16); hiệu lực 15 phút kể từ lần tính gần nhất (R-21).")
model CheckoutQuote {
  checkoutId: CheckoutId;
  @doc("Thời điểm báo giá hết hiệu lực = thời điểm tính báo giá + 15 phút (R-21). Sau mốc này PATCH/POST trên checkoutId trả 409 CHECKOUT_EXPIRED; đặt đơn trả 409 kèm báo giá mới.")
  expiresAt: Common.VietnamDateTime;
  @doc("Địa chỉ giao đã chọn; null khi người mua chưa chọn địa chỉ. Chưa có địa chỉ thì phí giao, tổng và methods đều để trống cho tới khi chọn địa chỉ.")
  address: QuoteAddress | null;
  @minItems(1) groups: QuoteStoreGroup[];
  @doc("Tổng tiền hàng của mọi nhóm.")
  subtotal: Amount;
  @doc("Tổng phí giao GHN của mọi nhóm. null khi chưa chọn địa chỉ.")
  shippingFee: Amount | null;
  @doc("Tổng giảm giá voucher của mọi nhóm.")
  discount: Amount;
  @doc("Tổng thanh toán toàn checkout. null khi chưa chọn địa chỉ (chưa có phí giao).")
  total: Amount | null;
  @doc("Phương thức khả dụng theo thứ tự hiển thị. Rỗng khi chưa chọn địa chỉ (phải chọn địa chỉ mới đặt được). Vi chỉ có khi Ví Anhà đang hoạt động, đã đặt mã PIN và số dư khả dụng ≥ total (R-09).")
  methods: PaymentMethod[];
  @doc("Số dư khả dụng Ví Anhà của người mua; 0 khi chưa có ví.")
  walletBalance: Amount;
  @doc("Người mua đã đặt mã PIN ví chưa; chưa đặt thì methods không có Vi (ví phải có PIN mới dùng được).")
  walletPinSet: boolean;
}

@doc("Voucher shop hiển thị trên màn chọn voucher. Chỉ gồm voucher đang trong thời gian hiệu lực, chưa kết thúc và còn lượt.")
model CheckoutVoucherOption {
  voucherId: Id;
  code: string;
  name: string;
  discountType: "SoTien" | "PhanTram";
  discountValue: string;
  maxDiscount: Amount | null;
  minOrderValue: Amount;
  endsAt: Common.VietnamDateTime;
  eligible: boolean;
  @doc("Lý do chưa áp được; null khi eligible = true.")
  ineligibleReason: "ChuaDatDonToiThieu" | "DaSuDung" | null;
  @doc("Mức giảm dự kiến trên subtotal hiện tại của đơn shop; 0 khi chưa đủ điều kiện.")
  estimatedDiscount: Amount;
  @doc("Voucher đang áp cho đơn shop này.")
  applied: boolean;
}
model CheckoutVoucherOptions { items: CheckoutVoucherOption[]; }

// ---------- Đặt đơn (C-034–C-037) ----------

model StoreNote {
  storeId: Id;
  @maxLength(500) note: string;
}

model PlaceOrderInput {
  checkoutId: CheckoutId;
  paymentMethod: PaymentMethod;
  @doc("Mã PIN Ví Anhà 6 số, bắt buộc khi paymentMethod = Vi; bỏ qua với phương thức khác và không tính vào khóa chống ghi trùng. Chưa đặt PIN trả 409 WALLET_PIN_REQUIRED; sai PIN trả 400 WALLET_PIN_INVALID; sai 5 lần liên tiếp khóa 30 phút (409 WALLET_PIN_LOCKED).")
  @pattern("^[0-9]{6}$")
  walletPin?: string;
  @doc("Ghi chú riêng cho từng đơn shop (R-03).")
  @maxItems(100)
  storeNotes?: StoreNote[];
}

model PlacedStoreOrder {
  storeId: Id;
  storeName: string;
  @doc("Mã hiển thị của đơn shop.")
  storeOrderCode: string;
  @doc("Đơn shop luôn bắt đầu ở ChoXacNhan; với VNPay, người bán chỉ thấy và xử lý sau khi đơn chính ThanhCong (R-20).")
  status: "ChoXacNhan";
  subtotal: Amount;
  shippingFee: Amount;
  discount: Amount;
  total: Amount;
}

@doc("Kết quả đặt hàng: một đơn chính và một đơn shop cho mỗi gian hàng (R-03).")
model OrderPlacement {
  orderId: Id;
  @doc("Mã hiển thị của đơn chính.")
  orderCode: string;
  storeOrders: PlacedStoreOrder[];
  paymentMethod: PaymentMethod;
  @doc("COD: Cho; Vi: ThanhCong; QR: Cho cho đến khi IPN xác nhận.")
  paymentStatus: PaymentStatus;
  total: Amount;
  @doc("URL VNPay sandbox để chuyển hướng khi paymentMethod = QR; null với phương thức khác.")
  paymentUrl: url | null;
  @doc("Hạn thanh toán VNPay (đặt đơn + 15 phút); null với phương thức khác. Thất bại hoặc quá hạn thì hủy đơn, trả tồn và đưa các dòng hàng về giỏ người mua (R-20). Trước hạn, người mua có thể lấy lại link (resumePayment) hoặc tự hủy để đặt lại từ giỏ (cancelPayment).")
  paymentExpiresAt: Common.VietnamDateTime | null;
  placedAt: Common.VietnamDateTime;
}
model OrderPlaced { @statusCode statusCode: 201; @body body: OrderPlacement; }

@doc("Lỗi 409 khi đặt đơn. quote khác null khi giá, tồn, voucher, phí giao hoặc khả năng thanh toán ví thay đổi; người mua xác nhận lại báo giá mới.")
model QuoteConflictBody {
  error: Common.ErrorBody;
  quote: CheckoutQuote | null;
}
model QuoteConflict { @statusCode statusCode: 409; @body body: QuoteConflictBody; }

// ---------- VNPay ----------

@doc("Tham số VNPay gửi về Return URL/IPN. Backend kiểm tra chữ ký trên toàn bộ tham số vnp_* nhận được, không chỉ các trường khai báo.")
model VnpayParams {
  @query vnp_TmnCode?: string;
  @query vnp_Amount?: string;
  @query vnp_BankCode?: string;
  @query vnp_BankTranNo?: string;
  @query vnp_CardType?: string;
  @query vnp_PayDate?: string;
  @query vnp_OrderInfo?: string;
  @query vnp_TransactionNo?: string;
  @query vnp_ResponseCode?: string;
  @query vnp_TransactionStatus?: string;
  @query vnp_TxnRef?: string;
  @query vnp_SecureHashType?: string;
  @query vnp_SecureHash?: string;
}

@doc("Kết quả hiển thị sau khi VNPay chuyển người mua về storefront. Trạng thái lấy từ dữ liệu backend đã ghi nhận. Khi paymentStatus là ThatBai/Huy, đơn đã bị hủy, tồn đã trả và sản phẩm đã về giỏ (R-20).")
model VnpayReturnResult {
  orderId: Id;
  orderCode: string;
  paymentStatus: PaymentStatus;
  total: Amount;
  @doc("vnp_ResponseCode nhận được, chỉ dùng để hiển thị thông báo.")
  responseCode: string;
}

@doc("Link VNPay tạo lại cho đơn chính đang chờ thanh toán. Hạn thanh toán giữ nguyên như lúc đặt đơn.")
model VnpayPaymentLink {
  paymentUrl: url;
  paymentExpiresAt: Common.VietnamDateTime;
}

@doc("Phản hồi IPN theo định dạng VNPay, luôn HTTP 200.")
model VnpayIpnAck {
  @doc("00 xác nhận thành công; 01 không tìm thấy đơn; 02 đơn đã được xác nhận trước đó; 04 sai số tiền; 97 sai chữ ký; 99 lỗi khác.")
  RspCode: "00" | "01" | "02" | "04" | "97" | "99";
  Message: string;
}

@route("/api/v1/checkout")
@useAuth(BearerAuth)
interface Checkout {
  @doc("C-030/C-024/C-029: tạo báo giá từ các dòng giỏ đã chọn hoặc từ một biến thể mua ngay. Có thể bỏ địa chỉ để xem tiền hàng và áp voucher trước; khi đó phí giao và tổng để trống cho tới khi chọn địa chỉ. Không giữ tồn.")
  @post @route("/preview") preview(@body body: PreviewInput): CheckoutQuote | QuoteErrors;

  @doc("C-031/C-032: đổi địa chỉ giao và tính lại phí giao, tổng tiền.")
  @patch @route("/{checkoutId}/address") selectAddress(@path checkoutId: CheckoutId, @body body: AddressSelection): CheckoutQuote | QuoteErrors;

  @doc("C-033: liệt kê voucher của một gian hàng trong báo giá kèm điều kiện áp dụng.")
  @get @route("/{checkoutId}/stores/{storeId}/vouchers") listStoreVouchers(@path checkoutId: CheckoutId, @path storeId: Id): CheckoutVoucherOptions | Errors;

  @doc("C-033: áp hoặc thay voucher cho đơn shop của gian hàng và tính lại báo giá.")
  @post @route("/{checkoutId}/vouchers") applyVoucher(@path checkoutId: CheckoutId, @body body: VoucherApplication): CheckoutQuote | QuoteErrors;

  @doc("C-033: gỡ voucher khỏi đơn shop của gian hàng.")
  @delete @route("/{checkoutId}/vouchers/{storeId}") removeVoucher(@path checkoutId: CheckoutId, @path storeId: Id): CheckoutQuote | QuoteErrors;

  @doc("C-035: storefront gửi lại tham số Return URL để đọc kết quả thanh toán của đơn thuộc người mua.")
  @get @route("/vnpay/return") verifyVnpayReturn(...VnpayParams): VnpayReturnResult | Errors;
}

@route("/api/v1/orders")
@useAuth(BearerAuth)
interface CheckoutOrders {
  @doc("C-037 (gồm C-034–C-036): đặt đơn từ báo giá. Báo giá chưa chọn địa chỉ (chưa có phí giao) thì trả 400 ADDRESS_REQUIRED, phải chọn địa chỉ trước. Bắt buộc Idempotency-Key, lưu 24 giờ (R-21); trong thời gian đó gửi lại cùng khóa và payload trả lại kết quả cũ. Đặt từ giỏ thì xóa các dòng giỏ đã đặt; VNPay thất bại/hết hạn đưa chúng về giỏ (R-20).")
  @post place(
    @doc("Khóa chống ghi trùng do client sinh cho mỗi lần xác nhận báo giá, ví dụ UUID; server lưu 24 giờ (R-21).")
    @header("Idempotency-Key")
    @minLength(16)
    @maxLength(128)
    @pattern("^[A-Za-z0-9_-]+$")
    idempotencyKey: string,
    @body body: PlaceOrderInput,
  ): OrderPlaced | QuoteConflict | Account.PrivateErrors | Account.Failure<400> | Account.Failure<503>;

  @doc("C-035: tạo lại link VNPay cho đơn chính QR của người mua đang chờ thanh toán và còn hạn, ví dụ khi người mua bấm quay lại từ trang VNPay (R-20). Không gia hạn. Quá hạn thì hủy đơn theo R-20 và trả 409 PAYMENT_EXPIRED; đơn không còn chờ thanh toán thì 409 PAYMENT_NOT_PENDING; VNPay chưa cấu hình thì 503 PAYMENT_UNAVAILABLE.")
  @post @route("/{orderId}/payment") resumePayment(@path orderId: Id): VnpayPaymentLink | Account.PrivateErrors | Account.Failure<409> | Account.Failure<503>;

  @doc("C-035: người mua hủy đơn VNPay đang chờ thanh toán: hủy mọi đơn shop, trả tồn, gỡ lượt dùng voucher và đưa sản phẩm về giỏ để đặt lại (R-20). Gọi lặp sau khi đã hủy trả 204. Đơn đã thanh toán hoặc không phải VNPay thì 409 PAYMENT_NOT_PENDING.")
  @post @route("/{orderId}/payment/cancellation") cancelPayment(@path orderId: Id): Account.NoContent | Account.PrivateErrors | Account.Failure<409>;
}

@route("/api/v1/payments/vnpay/ipn")
interface VnpayIpn {
  @doc("IPN máy chủ VNPay gọi. Không dùng phiên người dùng; xác thực bằng chữ ký vnp_SecureHash. Xử lý idempotent. vnp_TxnRef là ID đơn chính với thanh toán đơn hàng, hoặc mã giao dịch bắt đầu bằng NAP với nạp tiền Ví Anhà. Thanh toán đơn thất bại thì hủy đơn, trả tồn và đưa sản phẩm về giỏ (R-20); nạp ví thất bại thì giao dịch Nap chuyển ThatBai.")
  @get receive(...VnpayParams): VnpayIpnAck;
}
