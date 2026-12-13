import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;

@doc("Công cụ quản trị tua nhanh giao hàng giả lập (R-13) cho môi trường demo/kiểm thử. Chỉ bật khi API đặt DELIVERY_SIMULATION_TOOLS=true; khi tắt, mọi endpoint trừ /status trả 404 NOT_FOUND.")
namespace AdminDeliverySimulation;

@doc("ID bigint dương PostgreSQL truyền qua HTTP dạng chuỗi thập phân.")
@pattern("^[1-9][0-9]{0,18}$")
scalar EntityId extends string;

@doc("Cursor do server cấp dạng orderId:storeId của đơn shop cuối trang trước; client gửi lại nguyên văn.")
@pattern("^[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$")
scalar ShippingCursor extends string;

@doc("Số tiền VND nguyên, không âm, dạng chuỗi thập phân.")
@pattern("^(0|[1-9][0-9]{0,14})$")
scalar Vnd extends string;

model ShippingOrderQuery {
  @query cursor?: ShippingCursor;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @doc("Tìm theo mã đơn (DH…) hoặc mã đơn shop (DS…), không phân biệt hoa thường, khớp một phần.")
  @query @minLength(1) @maxLength(30) q?: string;
}

model SimulationStatus {
  @doc("true khi API đặt DELIVERY_SIMULATION_TOOLS=true; false thì danh sách và thao tác giao ngay trả 404.")
  enabled: boolean;
}

@doc("Một đơn shop đang ở trạng thái DangGiao chờ giao xong giả lập.")
model ShippingOrder {
  orderId: EntityId;
  storeId: EntityId;
  @doc("Mã đơn chính hiển thị cho người mua; null với đơn cũ chưa cấp mã.")
  orderCode: string | null;
  @doc("Mã đơn shop (DS…); null với đơn cũ chưa cấp mã.")
  storeOrderCode: string | null;
  storeName: string;
  @doc("Tên người nhận trên đơn.")
  recipientName: string;
  @doc("Thời điểm shop bàn giao vận chuyển (chuyển DangGiao); null với đơn cũ.")
  shippedAt: utcDateTime | null;
  @doc("Mốc hệ thống tự chuyển DaGiao (hanGiaoGiaLap); null với đơn cũ chưa có mốc.")
  simulatedDeliveryAt: utcDateTime | null;
  @doc("Tổng số lượng sản phẩm của đơn shop.")
  itemCount: int32;
  @doc("Tổng phải trả của đơn shop = tiền hàng − giảm giá + phí giao.")
  total: Vnd;
}

@doc("Kết quả giao ngay: đơn shop đã chuyển DaGiao theo đúng luồng giả lập tự động.")
model DeliveredOrder {
  orderId: EntityId;
  storeId: EntityId;
  storeOrderCode: string | null;
  status: "DaGiao";
  @doc("Thời điểm giao xong ghi vào đơn: lúc gọi, hoặc mốc giả lập nếu mốc đã qua.")
  deliveredAt: utcDateTime;
  @doc("Hạn người mua xác nhận/yêu cầu hoàn = deliveredAt + 7 ngày; quá hạn hệ thống tự chuyển DaNhan.")
  receiptDeadlineAt: utcDateTime;
}

model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;

interface DeliverySimulation {
  @doc("Trạng thái bật/tắt công cụ (DELIVERY_SIMULATION_TOOLS). Luôn trả lời cho nhân viên QuanTriVien/NhanVienVanHanh để màn hình hiển thị thông báo khi tắt.")
  @get @route("/status") getDeliverySimulationStatus(): SimulationStatus | Failure<401> | Failure<403> | Failure<500>;

  @doc("Đơn shop đang DangGiao, mới nhất trước (orderId, storeId giảm dần). Tắt công cụ: 404.")
  @get @route("/orders") listShippingOrders(...ShippingOrderQuery): Common.ListResponse<ShippingOrder> | Failures;

  @doc("Giao ngay một đơn shop DangGiao → DaGiao dùng chung luồng giả lập tự động (sự kiện DaGiao, thông báo người mua, hạn nhận hàng 7 ngày). Không tồn tại hoặc tắt công cụ: 404; không còn DangGiao (kể cả gọi lặp): 409 ORDER_STATUS_CONFLICT.")
  @post @route("/orders/{orderId}/stores/{storeId}/deliver") deliverShippingOrder(@path orderId: EntityId, @path storeId: EntityId): DeliveredOrder | Failures;
}
