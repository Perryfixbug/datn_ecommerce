import "@typespec/http";
import "./common/conventions.tsp";
import "./order-common.tsp";
using TypeSpec.Http;

@doc("Tra cứu và thao tác đơn shop của người mua: C-038–C-043. Đặt đơn (POST /orders) thuộc hợp đồng checkout.")
namespace Furniture.Shop.ShopOrders;
alias O = Furniture.Shop.OrderCommon;

@doc("Thao tác người mua được phép ở trạng thái hiện tại, server tính; backend vẫn kiểm tra lại khi ghi. confirmReceipt và requestReturn chỉ có khi đơn DaGiao và chưa quá returnDeadlineAt; markReturnShipped khi phiếu ChoGuiTra và chưa quá buyerShipDeadlineAt (R-19).")
union BuyerOrderAction {
  cancel: "cancel",
  confirmReceipt: "confirmReceipt",
  requestReturn: "requestReturn",
  markReturnShipped: "markReturnShipped",
}

@doc("Một đơn shop (cặp orderId/storeId) trong lịch sử của người mua.")
model BuyerOrderSummary {
  orderId: O.EntityId;
  storeId: O.EntityId;
  storeName: string;
  @doc("Mã đơn chính hiển thị.") orderCode: string;
  @doc("Mã đơn shop hiển thị.") storeOrderCode: string;
  placedAt: utcDateTime;
  status: O.ShopOrderStatus;
  paymentMethod: O.PaymentMethod;
  paymentStatus: O.PaymentStatus;
  @doc("Tổng phải trả của đơn shop = tiền hàng − giảm giá + phí giao.") total: O.Vnd;
  items: O.OrderLine[];
  latestEvent: O.OrderEvent | null;
  returnStatus: O.ReturnStatus | null;
}

model BuyerOrderDetail extends BuyerOrderSummary {
  shippingAddress: O.ShippingAddress;
  @doc("Ghi chú người mua cho shop lúc đặt.") note: string | null;
  voucherCode: string | null;
  @doc("Tổng tiền hàng trước giảm giá.") subtotal: O.Vnd;
  shippingFee: O.Vnd;
  discount: O.Vnd;
  trackingCode: string | null;
  timestamps: O.OrderTimestamps;
  cancellation: O.OrderCancellation | null;
  refund: O.OrderRefund | null;
  returnRequest: O.ReturnSummary | null;
  @doc("Dòng thời gian tăng dần, chỉ gồm sự kiện người mua được xem.") timeline: O.OrderEvent[];
  availableActions: BuyerOrderAction[];
}

model BuyerOrderQuery {
  @query cursor?: O.OrderCursor;
  @doc("Mặc định 10 theo kịch bản C-038.") @query @minValue(1) @maxValue(50) limit?: int32 = 10;
  @query status?: O.ShopOrderStatus;
  @doc("Ngày đặt từ (YYYY-MM-DD, Asia/Ho_Chi_Minh, bao gồm).") @query from?: Common.VietnamDate;
  @doc("Ngày đặt đến (YYYY-MM-DD, Asia/Ho_Chi_Minh, bao gồm).") @query to?: Common.VietnamDate;
}

model CancelOrderInput {
  @minLength(1) @maxLength(500) @pattern("\\S") reason: string;
}

@route("/api/v1/orders")
@useAuth(BearerAuth)
interface BuyerOrders {
  @doc("C-038: đơn shop của người mua hiện tại, mới nhất trước (placedAt giảm dần, rồi orderId, storeId).")
  @get listBuyerOrders(...BuyerOrderQuery): Common.ListResponse<BuyerOrderSummary> | O.ListErrors;

  @doc("C-039: chi tiết một đơn shop; 404 nếu đơn chính không thuộc người mua.")
  @get @route("/{orderId}/stores/{storeId}") getBuyerOrder(@path orderId: O.EntityId, @path storeId: O.EntityId): BuyerOrderDetail | O.Errors;

  @doc("C-039: chi tiết đơn shop theo mã đơn shop (storeOrderCode, DS…) cho URL trình duyệt; mã không phân biệt hoa thường. Trả 404 khi mã không tồn tại hoặc đơn không thuộc người mua.")
  @get @route("/by-code/{storeOrderCode}") getBuyerOrderByCode(@path storeOrderCode: Common.PublicCode): BuyerOrderDetail | O.ListErrors;

  @doc("C-040: hủy đơn shop khi còn ChoXacNhan (R-12); hoàn tồn và hoàn khoản đã thu vào Ví Anhà (R-15). Gọi lặp khi đã DaHuy do chính người mua trả 200.")
  @post @route("/{orderId}/stores/{storeId}/cancellation") cancelBuyerOrder(@path orderId: O.EntityId, @path storeId: O.EntityId, @body body: CancelOrderInput): BuyerOrderDetail | O.WriteErrors;

  @doc("C-041: xác nhận đã nhận khi DaGiao → DaNhan và giải ngân cho shop; người mua mất quyền hoàn hàng (R-19). Gọi lặp khi đã DaNhan trả 200.")
  @post @route("/{orderId}/stores/{storeId}/receipt") confirmBuyerOrderReceipt(@path orderId: O.EntityId, @path storeId: O.EntityId): BuyerOrderDetail | O.WriteErrors;

  @doc("C-042: gửi yêu cầu hoàn hàng khi đơn shop còn DaGiao và chưa quá returnDeadlineAt = deliveredAt + 7 ngày (R-19); đơn → DangHoanHang, phiếu ChoNguoiBan. Mỗi đơn shop tối đa một phiếu.")
  @post @route("/{orderId}/stores/{storeId}/return") requestBuyerReturn(@path orderId: O.EntityId, @path storeId: O.EntityId, @body body: O.ReturnRequestInput): O.ReturnCreated | O.WriteErrors;

  @doc("C-043: theo dõi phiếu hoàn hàng, phản hồi/từ chối của shop, hạn gửi hàng trả, phán quyết và hoàn tiền; 404 nếu chưa có phiếu.")
  @get @route("/{orderId}/stores/{storeId}/return") getBuyerReturn(@path orderId: O.EntityId, @path storeId: O.EntityId): O.ReturnDetail | O.Errors;

  @doc("C-043: người mua báo đã gửi hàng trả khi phiếu ChoGuiTra và chưa quá buyerShipDeadlineAt (R-19) → DangGuiTra; mã vận đơn tùy chọn. Gọi lặp khi đã DangGuiTra trả 200 và chỉ cập nhật returnTrackingCode nếu trước đó trống.")
  @post @route("/{orderId}/stores/{storeId}/return/shipment") markBuyerReturnShipped(@path orderId: O.EntityId, @path storeId: O.EntityId, @body body: O.ReturnShipmentInput): O.ReturnDetail | O.WriteErrors;
}
