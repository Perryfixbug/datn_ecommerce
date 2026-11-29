import "@typespec/http";
import "./common/conventions.tsp";
import "./order-common.tsp";
using TypeSpec.Http;

@doc("Xử lý đơn shop và hoàn hàng của người bán theo từng gian hàng sở hữu: S-024–S-031.")
namespace Furniture.Shop.SellerOrders;
alias O = Furniture.Shop.OrderCommon;

@doc("Thao tác người bán được phép ở trạng thái hiện tại, server tính; backend vẫn kiểm tra lại khi ghi. acceptReturn khi phiếu ChoNguoiBan; refuseReturn khi phiếu ChoNguoiBan và chưa quá sellerResponseDeadlineAt; confirmReturnReceipt khi phiếu DangGuiTra (R-19, R-24).")
union SellerOrderAction {
  confirm: "confirm",
  reject: "reject",
  markShipped: "markShipped",
  acceptReturn: "acceptReturn",
  refuseReturn: "refuseReturn",
  confirmReturnReceipt: "confirmReturnReceipt",
}

@doc("Một đơn shop thuộc gian hàng.")
model SellerOrderSummary {
  orderId: O.EntityId;
  storeId: O.EntityId;
  @doc("Mã đơn chính hiển thị.") orderCode: string;
  @doc("Mã đơn shop hiển thị.") storeOrderCode: string;
  buyerName: string;
  placedAt: utcDateTime;
  status: O.ShopOrderStatus;
  paymentMethod: O.PaymentMethod;
  paymentStatus: O.PaymentStatus;
  @doc("Tổng phải trả của đơn shop = tiền hàng − giảm giá + phí giao.") total: O.Vnd;
  items: O.OrderLine[];
  returnStatus: O.ReturnStatus | null;
}

model SellerOrderDetail extends SellerOrderSummary {
  @doc("Địa chỉ giao snapshot, cần cho giao hàng.") shippingAddress: O.ShippingAddress;
  note: string | null;
  voucherCode: string | null;
  subtotal: O.Vnd;
  shippingFee: O.Vnd;
  discount: O.Vnd;
  trackingCode: string | null;
  timestamps: O.OrderTimestamps;
  cancellation: O.OrderCancellation | null;
  refund: O.OrderRefund | null;
  returnRequest: O.ReturnSummary | null;
  @doc("Dòng thời gian tăng dần, chỉ gồm sự kiện người bán được xem.") timeline: O.OrderEvent[];
  availableActions: SellerOrderAction[];
}

model SellerOrderQuery {
  @query cursor?: O.OrderCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query status?: O.ShopOrderStatus;
  @doc("Tìm theo mã đơn chính, mã đơn shop hoặc tên người mua (không phân biệt hoa thường).") @query @minLength(1) @maxLength(100) search?: string;
  @doc("Ngày đặt từ (YYYY-MM-DD, Asia/Ho_Chi_Minh, bao gồm).") @query from?: Common.VietnamDate;
  @doc("Ngày đặt đến (YYYY-MM-DD, Asia/Ho_Chi_Minh, bao gồm).") @query to?: Common.VietnamDate;
  @query paymentMethod?: O.PaymentMethod;
}

model RejectOrderInput {
  @minLength(1) @maxLength(500) @pattern("\\S") reason: string;
}

model ShipmentStatusInput {
  @doc("Người bán chỉ được chuyển sang DangGiao; DaGiao do hệ thống giả lập (R-13).") status: "DangGiao";
  @doc("Mã vận đơn tùy chọn.") @minLength(1) @maxLength(50) @pattern("^[A-Za-z0-9._-]+$") trackingCode?: string;
}

@doc("Tóm tắt phiếu hoàn hàng trong danh sách của gian hàng.")
model SellerReturnSummary {
  orderId: O.EntityId;
  storeId: O.EntityId;
  orderCode: string;
  storeOrderCode: string;
  returnCode: string;
  buyerName: string;
  status: O.ReturnStatus;
  reason: string;
  requestedAmount: O.Vnd;
  requestedAt: utcDateTime;
  sellerResponseDeadlineAt: utcDateTime;
  @doc("Hạn người mua gửi hàng trả; null khi phiếu chưa được chấp nhận.") buyerShipDeadlineAt: utcDateTime | null;
  @doc("Thời điểm người mua báo đã gửi hàng trả.") shippedBackAt: utcDateTime | null;
  dispute: O.ReturnDispute | null;
}

model SellerReturnQuery {
  @query cursor?: O.OrderCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query status?: O.ReturnStatus;
  @doc("Tìm theo mã hoàn hàng, mã đơn hoặc tên người mua.") @query @minLength(1) @maxLength(100) search?: string;
}

@route("/api/v1/seller/stores/{storeId}/orders")
@useAuth(BearerAuth)
interface SellerOrders {
  @doc("S-024: đơn shop của gian hàng sở hữu, placedAt giảm dần rồi orderId. Không bao giờ gồm đơn QR chưa thanh toán thành công hoặc bị hủy do VNPay thất bại/hết hạn (R-20).")
  @get listSellerOrders(@path storeId: O.EntityId, ...SellerOrderQuery): Common.ListResponse<SellerOrderSummary> | O.ListErrors;

  @doc("S-025: chi tiết đơn shop của gian hàng.")
  @get @route("/{orderId}") getSellerOrder(@path storeId: O.EntityId, @path orderId: O.EntityId): SellerOrderDetail | O.Errors;

  @doc("S-026: ChoXacNhan → DangChuanBi; báo người mua. Gọi lặp khi đã DangChuanBi trả 200.")
  @post @route("/{orderId}/confirmation") confirmSellerOrder(@path storeId: O.EntityId, @path orderId: O.EntityId): SellerOrderDetail | O.WriteErrors;

  @doc("S-027: chỉ ở ChoXacNhan, bắt buộc lý do (R-12) → DaHuy; hoàn tồn và hoàn khoản đã thu vào Ví Anhà (R-15).")
  @post @route("/{orderId}/rejection") rejectSellerOrder(@path storeId: O.EntityId, @path orderId: O.EntityId, @body body: RejectOrderInput): SellerOrderDetail | O.WriteErrors;

  @doc("S-028: DangChuanBi → DangGiao, mã vận đơn tùy chọn (R-13). Gọi lặp khi đã DangGiao trả 200 và chỉ cập nhật trackingCode nếu trước đó trống.")
  @post @route("/{orderId}/shipment-status") updateSellerShipmentStatus(@path storeId: O.EntityId, @path orderId: O.EntityId, @body body: ShipmentStatusInput): SellerOrderDetail | O.WriteErrors;

  @doc("S-029: chi tiết phiếu hoàn hàng của đơn shop; 404 nếu chưa có phiếu.")
  @get @route("/{orderId}/return") getSellerReturn(@path storeId: O.EntityId, @path orderId: O.EntityId): O.ReturnDetail | O.Errors;

  @doc("S-030: chấp nhận khi phiếu ChoNguoiBan và chưa quá hạn 3 ngày → ChoGuiTra; người mua có 7 ngày gửi hàng trả (R-19). Không qua phân xử; chưa hoàn tiền, đơn giữ DangHoanHang (R-24). Gọi lặp khi phiếu đã ChoGuiTra trả 200.")
  @post @route("/{orderId}/return/acceptance") acceptSellerReturn(@path storeId: O.EntityId, @path orderId: O.EntityId): O.ReturnDetail | O.WriteErrors;

  @doc("S-031: từ chối yêu cầu hoàn (R-24) khi phiếu ChoNguoiBan và chưa quá sellerResponseDeadlineAt → DangTranhChap; tự mở tranh chấp dispute:orderId:storeId cho Admin A-033 phân xử trước khi gửi hàng (NguoiMuaThang → ChoGuiTra, NguoiBanThang → TuChoi, đơn DaNhan). Mỗi yêu cầu hoàn tối đa một tranh chấp; shop không kháng cáo.")
  @post @route("/{orderId}/return/refusal") refuseSellerReturn(@path storeId: O.EntityId, @path orderId: O.EntityId, @body body: O.ReturnRefusalInput): O.ReturnDetail | O.WriteErrors;

  @doc("S-030: xác nhận đã nhận hàng trả khi phiếu DangGuiTra (R-19) → HoanTat; hoàn toàn bộ khoản đã thu của đơn shop vào Ví Anhà người mua (R-15), đơn → DaHoanTien. Gọi lặp khi phiếu đã HoanTat do xác nhận này trả 200.")
  @post @route("/{orderId}/return/receipt") confirmSellerReturnReceipt(@path storeId: O.EntityId, @path orderId: O.EntityId): O.ReturnDetail | O.WriteErrors;
}

@route("/api/v1/seller/stores/{storeId}/returns")
@useAuth(BearerAuth)
interface SellerReturns {
  @doc("S-029: phiếu hoàn hàng của gian hàng, requestedAt giảm dần rồi orderId.")
  @get listSellerReturns(@path storeId: O.EntityId, ...SellerReturnQuery): Common.ListResponse<SellerReturnSummary> | O.ListErrors;
}
