import "@typespec/http";
import "./common/conventions.tsp";
import "./buyer-account.tsp";
using TypeSpec.Http;

@doc("Mô hình đơn shop, dòng hàng, dòng thời gian, hoàn tiền và hoàn hàng dùng chung cho người mua (C-038–C-043) và người bán (S-024–S-031).")
namespace Furniture.Shop.OrderCommon;
alias Account = Furniture.Shop.BuyerAccount;

@doc("ID bigint dương PostgreSQL truyền qua HTTP dạng chuỗi thập phân.")
@pattern("^[1-9][0-9]{0,18}$")
scalar EntityId extends string;

@doc("Số tiền VND nguyên, không âm, dạng chuỗi thập phân.")
@pattern("^(0|[1-9][0-9]{0,14})$")
scalar Vnd extends string;

@doc("Cursor mờ do server cấp từ (thời điểm sắp xếp, ID); client gửi lại nguyên văn.")
@minLength(1)
@maxLength(200)
@pattern("^[A-Za-z0-9_-]+$")
scalar OrderCursor extends string;

@doc("URL ảnh/video bằng chứng (R-14, R-19): https tuyệt đối hoặc đường dẫn nội bộ bắt đầu bằng '/'. Mỗi hồ sơ (phiếu hoàn hàng/tranh chấp, khiếu nại, báo cáo) tối đa 6 URL cho cả hồ sơ, tính gộp mọi lần gửi của mọi bên. Client tải file qua POST /api/v1/uploads/signature (Cloudinary, purpose evidence) rồi gửi URL; backend không tải hay diễn giải URL.")
@maxLength(500)
@pattern("^(?!.*\\x5c)(https://[^/\\s]+/|/(?!/))[^\\s]*$")
scalar EvidenceUrl extends string;

@doc("ID tranh chấp hoàn hàng, cùng định dạng Admin A-029/A-033: dispute:orderId:storeId. Chỉ mở khi shop từ chối yêu cầu hoàn; mỗi yêu cầu hoàn tối đa một tranh chấp (R-24).")
@pattern("^dispute:[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$")
scalar DisputeId extends string;

@doc("""
Trạng thái đơn shop (DonHangRieng.trangThaiDon). Chuyển trạng thái (R-12, R-13, R-19, R-20):
- ChoXacNhan: vừa đặt (đơn VNPay chỉ hiện với shop sau khi thanh toán thành công); người mua được hủy, shop được xác nhận/từ chối → DangChuanBi hoặc DaHuy.
- DangChuanBi: shop đã xác nhận, đang chuẩn bị → DangGiao.
- DangGiao: shop đã bàn giao vận chuyển → DaGiao do hệ thống giả lập. Vẫn tiếp tục khi gian hàng chuyển TamDong/BiKhoa.
- DaGiao: đã giao; người mua được yêu cầu hoàn hàng tới returnDeadlineAt = deliveredAt + 7 ngày. Người mua xác nhận đã nhận, hoặc quá 7 ngày không có yêu cầu hoàn → DaNhan; có yêu cầu hoàn → DangHoanHang.
- DaNhan: hoàn thành và giải ngân cho shop; không còn quyền hoàn hàng, không thu hồi sau giải ngân.
- DaHuy: người mua hủy, shop từ chối, VNPay thất bại/hết hạn, hoặc gian hàng chuyển TamDong/BiKhoa khi đơn còn ChoXacNhan/DangChuanBi (R-20); khoản đã thu hoàn vào Ví Anhà (R-15).
- DangHoanHang: có phiếu hoàn hàng đang xử lý hoặc tranh chấp. Phiếu DaHuy hoặc TuChoi → DaNhan; phiếu HoanTat → DaHoanTien.
- DaHoanTien: đã hoàn toàn bộ khoản đã thu vào Ví Anhà (R-15).
""")
union ShopOrderStatus {
  ChoXacNhan: "ChoXacNhan",
  DangChuanBi: "DangChuanBi",
  DangGiao: "DangGiao",
  DaGiao: "DaGiao",
  DaNhan: "DaNhan",
  DaHuy: "DaHuy",
  DangHoanHang: "DangHoanHang",
  DaHoanTien: "DaHoanTien",
}

@doc("Phương thức thanh toán của đơn chính: Ví Anhà, VNPay (QR) hoặc COD.")
union PaymentMethod {
  COD: "COD",
  QR: "QR",
  Vi: "Vi",
}

@doc("Trạng thái thanh toán của đơn chính (DonHang.trangThai): Cho = chờ thanh toán/chưa thu COD, ThanhCong, ThatBai, Huy. Trong thống kê và tiền tạm giữ, đơn shop COD được tính là đã thanh toán từ khi DaGiao (R-22).")
union PaymentStatus {
  Cho: "Cho",
  ThanhCong: "ThanhCong",
  ThatBai: "ThatBai",
  Huy: "Huy",
}

@doc("Bên thực hiện một thao tác trên đơn.")
union OrderActor {
  NguoiMua: "NguoiMua",
  NguoiBan: "NguoiBan",
  HeThong: "HeThong",
  NhanVienSan: "NhanVienSan",
}

@doc("Loại sự kiện trên dòng thời gian đơn shop và hoàn hàng. GuiHangTra: người mua gửi hàng trả; NhanHangTra: shop xác nhận đã nhận hàng trả; HuyHoan: phiếu hoàn bị hủy do quá hạn gửi hàng; TuChoiHoan: shop từ chối yêu cầu hoàn và mở tranh chấp (R-24).")
union OrderEventType {
  DatHang: "DatHang",
  ThanhToan: "ThanhToan",
  XacNhan: "XacNhan",
  TuChoi: "TuChoi",
  Huy: "Huy",
  GiaoVanChuyen: "GiaoVanChuyen",
  DaGiao: "DaGiao",
  DaNhan: "DaNhan",
  YeuCauHoan: "YeuCauHoan",
  ChapNhanHoan: "ChapNhanHoan",
  GuiHangTra: "GuiHangTra",
  NhanHangTra: "NhanHangTra",
  HuyHoan: "HuyHoan",
  TuChoiHoan: "TuChoiHoan",
  PhanQuyet: "PhanQuyet",
  HoanTien: "HoanTien",
}

@doc("Một mốc trên dòng thời gian, sắp tăng dần theo occurredAt.")
model OrderEvent {
  eventId: EntityId;
  type: OrderEventType;
  actor: OrderActor;
  @doc("Tiêu đề hiển thị tiếng Việt do server sinh.") title: string;
  description: string | null;
  occurredAt: utcDateTime;
}

@doc("Dòng hàng snapshot tại thời điểm đặt; giữ nguyên khi sản phẩm/biến thể bị ẩn hoặc xóa.")
model OrderLine {
  @doc("Dòng đơn khóa theo (orderId, storeId, variantId).") variantId: EntityId;
  productId: EntityId;
  @doc("Mã sản phẩm công khai (SP…) để dẫn tới trang sản phẩm trên storefront; vẫn có khi sản phẩm đã ẩn/xóa (trang sản phẩm khi đó trả 404).") productCode: string;
  name: string;
  variantName: string;
  @minValue(1) quantity: int32;
  @doc("Đơn giá sau giá sỉ tại thời điểm đặt.") unitPrice: Vnd;
  @doc("Phần giảm giá voucher phân bổ cho dòng.") discount: Vnd;
  @doc("quantity × unitPrice − discount.") total: Vnd;
  imageUrl: string | null;
}

@doc("Địa chỉ giao snapshot ở đơn chính.")
model ShippingAddress {
  recipientName: string;
  phone: string;
  province: string;
  ward: string;
  detail: string;
  @doc("Địa chỉ đầy đủ đã ghép để hiển thị.") address: string;
}

@doc("Lý do hủy/từ chối đơn shop. Hủy do gian hàng TamDong/BiKhoa (R-20) hoặc VNPay thất bại/hết hạn có cancelledBy = HeThong.")
model OrderCancellation {
  cancelledBy: OrderActor;
  reason: string;
  cancelledAt: utcDateTime;
}

@doc("Trạng thái hoàn tiền của đơn shop (DonHangRieng.trangThaiHoanTien): Khong, ChoKichHoatVi (ví người mua chưa kích hoạt), DaHoan, QuaHan (hết hạn nhận).")
union RefundStatus {
  Khong: "Khong",
  ChoKichHoatVi: "ChoKichHoatVi",
  DaHoan: "DaHoan",
  QuaHan: "QuaHan",
}

@doc("Hoàn tiền của đơn shop; luôn vào Ví Anhà của người mua (R-15). null khi không phát sinh hoàn tiền.")
model OrderRefund {
  status: RefundStatus;
  amount: Vnd;
  destination: "ViAnha";
  refundedAt: utcDateTime | null;
  @doc("Hạn kích hoạt ví để nhận tiền khi status = ChoKichHoatVi.") claimDeadlineAt: utcDateTime | null;
}

@doc("Mốc thời gian đơn shop (R-13, R-19). Cơ chế đếm thời gian còn mở; các mốc hạn là giá trị server đã tính.")
model OrderTimestamps {
  placedAt: utcDateTime;
  confirmedAt: utcDateTime | null;
  shippedAt: utcDateTime | null;
  @doc("Ngày giao dự kiến (ngày thuần Asia/Ho_Chi_Minh, YYYY-MM-DD).") expectedDeliveryDate: Common.VietnamDate | null;
  deliveredAt: utcDateTime | null;
  @doc("Thời điểm hệ thống tự chuyển DaNhan nếu đơn còn DaGiao và chưa có yêu cầu hoàn: deliveredAt + 7 ngày, bằng returnDeadlineAt (R-19); null khi chưa DaGiao.") autoCompleteAt: utcDateTime | null;
  @doc("Thời điểm chuyển DaNhan (người mua xác nhận, hệ thống tự xác nhận, phiếu hoàn DaHuy hoặc TuChoi); cũng là thời điểm giải ngân cho shop.") receivedAt: utcDateTime | null;
  @doc("NguoiMua khi người mua bấm Đã nhận; HeThong với mọi trường hợp tự chuyển DaNhan.") receiptConfirmedBy: "NguoiMua" | "HeThong" | null;
  @doc("Hạn gửi yêu cầu hoàn hàng: deliveredAt + 7 ngày, chỉ áp dụng khi đơn còn DaGiao (R-19); null khi chưa DaGiao.") returnDeadlineAt: utcDateTime | null;
  cancelledAt: utcDateTime | null;
}

@doc("""
Trạng thái phiếu hoàn hàng (HoanHang.trangThai, R-19):
- ChoNguoiBan: chờ shop chấp nhận hoặc từ chối trước sellerResponseDeadlineAt (3 ngày); chấp nhận hoặc quá hạn (tự chấp nhận) → ChoGuiTra; từ chối → DangTranhChap (R-24).
- ChoGuiTra: đã chấp nhận, chờ người mua gửi hàng trả trước buyerShipDeadlineAt (7 ngày); quá hạn → DaHuy.
- DangGuiTra: người mua đã gửi hàng trả; shop xác nhận đã nhận → HoanTat. Không có tranh chấp sau khi nhận hàng trả (R-24).
- DangTranhChap: shop đã từ chối, chờ sàn phân xử (A-033); phân xử trước, gửi hàng sau: NguoiMuaThang → ChoGuiTra, NguoiBanThang → TuChoi (R-24).
- HoanTat: đã hoàn toàn bộ khoản đã thu vào Ví Anhà (R-15); đơn shop DaHoanTien.
- TuChoi: sàn phân xử shop thắng (NguoiBanThang), không hoàn tiền; đơn shop DaNhan và giải ngân.
- DaHuy: người mua không gửi hàng trong hạn; đơn shop DaNhan và giải ngân.
""")
union ReturnStatus {
  ChoNguoiBan: "ChoNguoiBan",
  ChoGuiTra: "ChoGuiTra",
  DangGuiTra: "DangGuiTra",
  DangTranhChap: "DangTranhChap",
  HoanTat: "HoanTat",
  TuChoi: "TuChoi",
  DaHuy: "DaHuy",
}

@doc("Cách phiếu được chấp nhận hoặc kết luận: TuDong (quá hạn 3 ngày tự chấp nhận), NguoiBan (shop chấp nhận, không phân xử thêm), NhanVien (sàn phân xử sau khi shop từ chối, R-24).")
union ReturnResolution {
  TuDong: "TuDong",
  NguoiBan: "NguoiBan",
  NhanVien: "NhanVien",
}

@doc("Kết quả phân xử, cùng miền giá trị với Admin A-033 (R-04).")
union DisputeOutcome {
  NguoiMuaThang: "NguoiMuaThang",
  NguoiBanThang: "NguoiBanThang",
}

@doc("Bên chịu phí gửi trả hàng (R-19, R-24): người mua khai khi gửi yêu cầu; NguoiBan khi lỗi của shop (hàng lỗi, sai mô tả), NguoiMua khi người mua đổi ý. Chỉ ghi nhận, không tính số tiền ở bản dev.")
union ReturnShippingFeeBearer {
  NguoiBan: "NguoiBan",
  NguoiMua: "NguoiMua",
}

model ReturnRequestInput {
  @minLength(1) @maxLength(200) @pattern("\\S") reason: string;
  @minLength(1) @maxLength(2000) @pattern("\\S") description: string;
  @doc("Người mua khai bên chịu phí gửi trả theo lý do: NguoiBan nếu lỗi shop, NguoiMua nếu đổi ý (R-19).") returnShippingFeeBearer: ReturnShippingFeeBearer;
  @doc("1–6 URL ảnh/video bằng chứng; tính vào giới hạn 6 URL của cả hồ sơ (R-19).") @minItems(1) @maxItems(6) evidenceUrls: EvidenceUrl[];
}

model ReturnShipmentInput {
  @doc("Mã vận đơn gửi trả, tùy chọn.") @minLength(1) @maxLength(50) @pattern("^[A-Za-z0-9._-]+$") trackingCode?: string;
}

@doc("Shop từ chối yêu cầu hoàn (R-24); chỉ khi phiếu ChoNguoiBan và chưa quá sellerResponseDeadlineAt.")
model ReturnRefusalInput {
  @minLength(1) @maxLength(1000) @pattern("\\S") reason: string;
  @doc("URL bằng chứng của shop, tùy chọn. Tổng URL của cả hồ sơ (gồm bằng chứng người mua) không vượt 6 (R-19); vượt trả 409 EVIDENCE_LIMIT_EXCEEDED.") @maxItems(5) evidenceUrls?: EvidenceUrl[];
}

@doc("Lời từ chối hoàn của shop, mở tranh chấp cho sàn phân xử; hai bên tham gia đều xem được (R-05, R-24).")
model ReturnRefusal {
  @doc("Lý do từ chối.") reason: string;
  @doc("Bằng chứng của shop; có thể rỗng.") evidenceUrls: EvidenceUrl[];
  refusedAt: utcDateTime;
}

@doc("Phần tranh chấp công khai với hai bên; chỉ nhân viên xem qua Admin mới có người xử lý.")
model ReturnDispute {
  disputeId: DisputeId;
  status: "ChoXuLy" | "DaPhanQuyet";
  outcome: DisputeOutcome | null;
  @doc("Lý do phân quyết công khai.") reason: string | null;
  openedAt: utcDateTime;
  decidedAt: utcDateTime | null;
}

@doc("Tóm tắt hoàn hàng nhúng trong chi tiết đơn.")
model ReturnSummary {
  returnCode: string;
  status: ReturnStatus;
  requestedAt: utcDateTime;
  sellerResponseDeadlineAt: utcDateTime;
  @doc("Hạn người mua gửi hàng trả; null khi phiếu chưa được chấp nhận.") buyerShipDeadlineAt: utcDateTime | null;
}

@doc("Chi tiết phiếu hoàn hàng của một đơn shop, cùng tập trường cho người mua và người bán tham gia; hai bên xem được bằng chứng của nhau (R-19).")
model ReturnDetail {
  orderId: EntityId;
  storeId: EntityId;
  orderCode: string;
  storeOrderCode: string;
  returnCode: string;
  status: ReturnStatus;
  reason: string;
  description: string;
  @doc("Bằng chứng người mua gửi kèm yêu cầu.") evidenceUrls: EvidenceUrl[];
  @doc("Giá trị đề nghị hoàn: toàn bộ khoản đã thu của đơn shop (R-04, R-19).") requestedAmount: Vnd;
  @doc("Bên chịu phí gửi trả; không có số tiền (R-19).") returnShippingFeeBearer: ReturnShippingFeeBearer;
  requestedAt: utcDateTime;
  @doc("requestedAt + 3 ngày; quá hạn chưa phản hồi thì tự chấp nhận (R-19).") sellerResponseDeadlineAt: utcDateTime;
  @doc("Thời điểm shop chấp nhận/từ chối yêu cầu hoặc hệ thống tự chấp nhận.") respondedAt: utcDateTime | null;
  @doc("Thời điểm phiếu chuyển ChoGuiTra (shop chấp nhận, tự chấp nhận hoặc người mua thắng tranh chấp trước gửi hàng).") acceptedAt: utcDateTime | null;
  @doc("acceptedAt + 7 ngày; quá hạn chưa gửi hàng thì phiếu DaHuy, đơn DaNhan (R-19). null khi chưa chấp nhận.") buyerShipDeadlineAt: utcDateTime | null;
  @doc("Thời điểm người mua báo đã gửi hàng trả.") shippedBackAt: utcDateTime | null;
  @doc("Mã vận đơn gửi trả người mua nhập, nếu có.") returnTrackingCode: string | null;
  @doc("Thời điểm shop xác nhận đã nhận hàng trả.") receivedBackAt: utcDateTime | null;
  resolution: ReturnResolution | null;
  @doc("Lời từ chối của shop; null khi shop chưa từ chối.") refusal: ReturnRefusal | null;
  dispute: ReturnDispute | null;
  refund: OrderRefund | null;
  @doc("Thời điểm phiếu kết thúc (HoanTat, TuChoi hoặc DaHuy).") completedAt: utcDateTime | null;
  timeline: OrderEvent[];
}

alias Errors = Account.Failure<401> | Account.Failure<403> | Account.Failure<404>;
alias WriteErrors = Errors | Account.Failure<400> | Account.Failure<409>;
alias ListErrors = Errors | Account.Failure<400>;

model ReturnCreated {
  @statusCode statusCode: 201;
  @body body: ReturnDetail;
}
