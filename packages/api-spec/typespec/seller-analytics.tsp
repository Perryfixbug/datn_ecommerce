import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

@doc("Thống kê người bán S-045–S-051 và S-062: dùng công thức, kỳ và kiểu dữ liệu Admin A-036–A-041 nhưng chỉ trên đơn shop của một cửa hàng (R-11, R-18).")
namespace Furniture.Shop.SellerAnalytics;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias Errors = Account.PrivateErrors | Account.Failure<400>;

@doc("Số tiền VND nguyên dạng chuỗi thập phân; có thể âm khi hoàn tiền vượt doanh thu trong kỳ.")
@pattern("^-?(0|[1-9][0-9]{0,17})$")
scalar SignedVnd extends string;

@doc("Số tiền VND nguyên không âm dạng chuỗi thập phân.")
@pattern("^(0|[1-9][0-9]{0,17})$")
scalar Vnd extends string;

@doc("Tỷ lệ trong [0, 1], không phải phần trăm; null khi mẫu số bằng 0.")
@minValue(0)
@maxValue(1)
scalar Ratio extends float64;

@doc("S-049 (R-22). Lựa chọn kỳ: Hôm nay (today), 7 ngày (last7Days), 30 ngày (last30Days), Tùy chọn (from/to). Không truyền gì thì dùng last30Days. Không kết hợp period với from/to. Khoảng tối đa 366 ngày.")
model PeriodQuery {
  @query
  @doc("today: từ 00:00 Asia/Ho_Chi_Minh hôm nay tới thời điểm request; last7Days/last30Days: 7 × 24 hoặc 30 × 24 giờ trước thời điểm request (như A-037).")
  period?: "today" | "last7Days" | "last30Days";

  @query
  @doc("Bắt đầu khoảng tùy chọn, ISO 8601 có offset, bao gồm; phải đi cùng to.")
  from?: utcDateTime;

  @query
  @doc("Kết thúc khoảng tùy chọn, không bao gồm; phải đi cùng from, lớn hơn from và không vượt thời điểm request.")
  to?: utcDateTime;
}

@doc("Kỳ đã áp dụng và kỳ trước cùng độ dài dùng để so sánh.")
model PeriodRange {
  @doc("Đầu kỳ UTC, bao gồm.") from: utcDateTime;
  @doc("Cuối kỳ UTC, không bao gồm.") to: utcDateTime;
  @doc("Đầu kỳ trước = from − (to − from).") previousFrom: utcDateTime;
  @doc("Cuối kỳ trước = from, không bao gồm.") previousTo: utcDateTime;
}

@doc("Số đơn shop (DonHangRieng) theo trạng thái hiện tại; trạng thái không có đơn trả 0.")
model ShopOrdersByStatus {
  ChoXacNhan: int32;
  DangChuanBi: int32;
  DangGiao: int32;
  DaGiao: int32;
  DaNhan: int32;
  DaHuy: int32;
  DangHoanHang: int32;
  DaHoanTien: int32;
}

@doc("Việc cần làm theo thời gian thực, không lọc theo kỳ.")
model TodoCounts {
  @doc("Đơn shop đang ChoXacNhan.") pendingConfirmation: int32;
  @doc("Đơn shop đang DangChuanBi.") preparing: int32;
  @doc("Phiếu hoàn hàng chờ shop xử lý: ChoNguoiBan (chấp nhận/từ chối) hoặc DangGuiTra (xác nhận đã nhận hàng trả) theo R-19.") pendingReturns: int32;
  @doc("Đánh giá sản phẩm/shop của cửa hàng chưa có phản hồi.") unansweredReviews: int32;
  @doc("Hội thoại của cửa hàng còn tin chưa đọc phía shop.") unreadConversations: int32;
  @doc("Mốc UTC lấy snapshot.") asOf: utcDateTime;
}

model Overview {
  ...PeriodRange;
  @doc("Số DonHangRieng của cửa hàng có DonHang.thoiGianDat trong kỳ.") totalOrders: int32;
  @doc("Giá trị totalOrders của kỳ trước cùng độ dài.") previousTotalOrders: int32;
  @doc("Phân rã totalOrders theo trạng thái hiện tại của đơn shop.") byStatus: ShopOrdersByStatus;
  todo: TodoCounts;
}

model FinanceMetrics {
  @doc("Doanh thu gộp: Σ(donGia × soLuong − giamGiaPhanBo) của DonHangRieng không DaHuy được tính là đã thanh toán trong kỳ, trừ GiaoDichVi HoanTien/ThanhCong của cửa hàng hoàn tất trong kỳ; không gồm phí giao (R-22). Đơn VNPay/Ví tính theo thời điểm GiaoDichVi ThanhToan/ThanhCong hoàn tất; đơn COD tính đã thanh toán từ thời điểm DaGiao (deliveredAt). Công thức A-041 lọc theo storeId.") grossRevenue: SignedVnd;
  @doc("Doanh thu thực nhận: Σ GiaoDichVi NhanTien/ThanhCong của cửa hàng có thoiGianHoanTat trong kỳ. Mỗi giao dịch NhanTien đã trừ phí sàn; không có giao dịch phí sàn riêng nên không trả chỉ số phí sàn (R-22).") netReceived: Vnd;
  @doc("Số đơn shop có GiaoDichVi NhanTien/ThanhCong hoàn tất trong kỳ (đơn đã giải ngân).") settledOrders: int32;
}

model HeldFunds {
  @doc("Tiền tạm giữ: Σ tiền hàng ròng (donGia × soLuong − giamGiaPhanBo, không gồm phí giao) của đơn shop đã thanh toán (VNPay/Ví thành công, COD từ khi DaGiao), không DaHuy/DaHoanTien và chưa có NhanTien/ThanhCong (R-22). Snapshot hiện tại, không lọc theo kỳ.") amount: Vnd;
  @doc("Số đơn shop đang tạm giữ tiền.") orderCount: int32;
  @doc("Mốc UTC lấy snapshot.") asOf: utcDateTime;
}

model Finance {
  ...PeriodRange;
  current: FinanceMetrics;
  @doc("Cùng công thức trên kỳ trước.") previous: FinanceMetrics;
  held: HeldFunds;
}

model OperationsMetrics {
  @doc("Số DonHangRieng của cửa hàng có DonHang.thoiGianDat trong kỳ.") totalOrders: int32;
  @doc("Trong totalOrders: đơn shop đã tới Đã giao, tức trangThaiDon ∈ {DaGiao, DaNhan, DangHoanHang, DaHoanTien}.") deliveredOrders: int32;
  @doc("Trong totalOrders: đơn shop DaHuy (người mua hủy, shop từ chối hoặc thanh toán thất bại).") cancelledOrders: int32;
  @doc("Trong deliveredOrders: đơn shop có bản ghi HoanHang (mọi trạng thái/kết quả).") returnRequestedOrders: int32;
  @doc("deliveredOrders / totalOrders.") deliveredRate: Ratio | null;
  @doc("cancelledOrders / totalOrders (cancelRate của A-039).") cancelRate: Ratio | null;
  @doc("Tỷ lệ hoàn = returnRequestedOrders / deliveredOrders (R-18, không có ở Admin).") returnRate: Ratio | null;
}

model Operations {
  ...PeriodRange;
  current: OperationsMetrics;
  @doc("Cùng công thức trên kỳ trước.") previous: OperationsMetrics;
}

model GrowthPoint {
  @doc("Ngày lịch Asia/Ho_Chi_Minh, YYYY-MM-DD; ngày đầu/cuối có thể chỉ là phần giao với kỳ.") date: Common.VietnamDate;
  @doc("Doanh thu gộp của ngày theo công thức grossRevenue, phân ngày theo thời điểm được tính là đã thanh toán (COD: deliveredAt) hoặc thoiGianHoanTat giao dịch hoàn tiền.") revenue: SignedVnd;
  @doc("Số DonHangRieng của cửa hàng đặt trong ngày (DonHang.thoiGianDat).") orders: int32;
}

model Growth {
  ...PeriodRange;
  @doc("Mỗi ngày lịch giao với kỳ một điểm, tăng dần theo ngày; ngày không có dữ liệu trả 0.") points: GrowthPoint[];
  @doc("Tổng revenue của points.") totalRevenue: SignedVnd;
  @doc("Tổng orders của points.") totalOrders: int32;
  @doc("Tổng doanh thu gộp của kỳ trước cùng độ dài.") previousTotalRevenue: SignedVnd;
  @doc("Tổng số đơn của kỳ trước cùng độ dài.") previousTotalOrders: int32;
}

model TopProduct {
  productId: Id;
  @doc("Tên hiện tại của sản phẩm; nếu sản phẩm đã xóa mềm thì dùng tenSanPham snapshot gần nhất.") name: string;
  @doc("Ảnh đầu tiên hiện tại; null nếu không còn.") imageUrl: string | null;
  @doc("Σ soLuong của ChiTietDonHang tính vào doanh thu; không trừ số lượng hoàn.") unitsSold: int32;
  @doc("Σ(donGia × soLuong − giamGiaPhanBo); không phân bổ hoàn tiền theo dòng.") revenue: Vnd;
}

model TopProducts {
  ...PeriodRange;
  @doc("Tối đa 5 sản phẩm, xếp revenue giảm dần, unitsSold giảm dần rồi productId tăng dần. Tập đơn như grossRevenue (đơn được tính là đã thanh toán trong kỳ, COD từ DaGiao, bỏ DaHuy).") items: TopProduct[];
}

@doc("Tệp Excel tải trực tiếp, tạo đồng bộ.")
model AnalyticsWorkbook {
  @statusCode statusCode: 200;
  @header("Content-Type") contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  @doc("attachment; filename=\"bao-cao-{storeId}-{YYYYMMDD}-{YYYYMMDD}.xlsx\" theo ngày Asia/Ho_Chi_Minh của from và to − 1 giây.")
  @header("Content-Disposition")
  contentDisposition: string;
  @body body: bytes;
}

@route("/api/v1/seller/stores/{storeId}/analytics")
@useAuth(BearerAuth)
interface SellerAnalytics {
  @doc("S-045 tổng quan đơn shop trong kỳ và việc cần làm theo thời gian thực.")
  @get @route("/overview") getOverview(@path storeId: Id, ...PeriodQuery): Overview | Errors;
  @doc("S-046 doanh thu gộp, thực nhận (đã trừ phí sàn) theo kỳ và tiền tạm giữ hiện tại.")
  @get @route("/finance") getFinance(@path storeId: Id, ...PeriodQuery): Finance | Errors;
  @doc("S-047 tổng đơn, đơn giao/hủy, tỷ lệ hoàn theo kỳ và kỳ trước.")
  @get @route("/operations") getOperations(@path storeId: Id, ...PeriodQuery): Operations | Errors;
  @doc("S-048 doanh thu gộp và số đơn theo ngày.")
  @get @route("/growth") getGrowth(@path storeId: Id, ...PeriodQuery): Growth | Errors;
  @doc("S-050 top 5 sản phẩm theo doanh thu.")
  @get @route("/top-products") getTopProducts(@path storeId: Id, ...PeriodQuery): TopProducts | Errors;
  @doc("S-051 xuất các sheet Tổng quan, Tài chính, Vận hành, Tăng trưởng, Top sản phẩm theo cùng bộ lọc; dùng GET tải trực tiếp (R-22).")
  @get @route("/export") exportWorkbook(@path storeId: Id, ...PeriodQuery): AnalyticsWorkbook | Errors;
}

model VoucherPerformance {
  voucherId: Id;
  code: string | null;
  name: string;
  @doc("Số DonHangRieng không DaHuy dùng voucher, đặt trong kỳ.") usedOrders: int32;
  @doc("Σ giamGiaPhanBo của các đơn đó.") discountTotal: Vnd;
  @doc("Σ(donGia × soLuong − giamGiaPhanBo) của các đơn đó; doanh thu quy về voucher, không trừ hoàn tiền.") revenue: Vnd;
}

model VoucherTotals {
  @doc("Số DonHangRieng không DaHuy có idVoucher, đặt trong kỳ.") usedOrders: int32;
  @doc("Σ giamGiaPhanBo của các đơn đó.") discountTotal: Vnd;
  @doc("Σ(donGia × soLuong − giamGiaPhanBo) của các đơn đó.") revenue: Vnd;
}

model VoucherMarketing {
  ...VoucherTotals;
  @doc("Tối đa 50 voucher có lượt dùng trong kỳ, xếp usedOrders giảm dần rồi voucherId tăng dần.") items: VoucherPerformance[];
}

@doc("Không đếm lượt xem video ngắn (R-23); chỉ có số video hiện có.")
model ShortVideoMarketing {
  @doc("Số video ngắn của cửa hàng tại thời điểm request (video đã gỡ bị xóa cứng nên không tính).") totalVideos: int32;
}

model MarketingAnalytics {
  ...PeriodRange;
  vouchers: VoucherMarketing;
  @doc("Cùng chỉ số voucher trên kỳ trước, không kèm items.") previousVouchers: VoucherTotals;
  shortVideos: ShortVideoMarketing;
}

@route("/api/v1/seller/stores/{storeId}/marketing/analytics")
@useAuth(BearerAuth)
interface SellerMarketingAnalytics {
  @doc("S-062 hiệu quả voucher theo kỳ và số video ngắn hiện có; không có chỉ số lượt xem (R-23), livestream hoãn theo R-18.")
  @get getMarketing(@path storeId: Id, ...PeriodQuery): MarketingAnalytics | Errors;
}
