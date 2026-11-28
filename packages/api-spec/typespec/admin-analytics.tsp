import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminAnalytics;

model OverviewQuery {
  @query @doc("Không truyền thì lấy mọi đơn từ khi bắt đầu vận hành tới lúc request; last7Days là 7 × 24 giờ trước thời điểm request.") period?: "last7Days";
  @query @doc("Bắt đầu khoảng tùy chọn, bao gồm; phải đi cùng to.") from?: utcDateTime;
  @query @doc("Kết thúc khoảng tùy chọn, không bao gồm; phải đi cùng from.") to?: utcDateTime;
}

model OrdersByStatus {
  Cho: int32;
  ThanhCong: int32;
  ThatBai: int32;
  Huy: int32;
}

model Overview {
  @doc("Mốc đầu UTC của kỳ; null nếu lấy từ khi sàn bắt đầu vận hành.") from: utcDateTime | null;
  @doc("Mốc cuối UTC của kỳ, không bao gồm.") to: utcDateTime;
  @doc("Số DonHang đặt trong kỳ, không phải số DonHangRieng.") totalOrders: int32;
  byStatus: OrdersByStatus;
}

model WalletBalances {
  @doc("Tổng số dư ví người mua hiện tại, VND nguyên dạng chuỗi; không lọc theo kỳ.") buyers: string;
  @doc("Tổng số dư ví người bán hiện tại, VND nguyên dạng chuỗi; không lọc theo kỳ.") sellers: string;
  @doc("Mốc UTC lấy snapshot số dư ví; không phải số dư lịch sử tại mốc to.") asOf: utcDateTime;
}

model Finance {
  @doc("Mốc đầu UTC của kỳ giao dịch; null nếu lấy từ khi bắt đầu vận hành.") from: utcDateTime | null;
  @doc("Mốc cuối UTC của kỳ giao dịch, không bao gồm.") to: utcDateTime;
  @doc("Tổng GiaoDichVi ThanhToan/ThanhCong có thoiGianHoanTat trong kỳ, VND nguyên dạng chuỗi; không bao gồm NhanTien/PhiSan.") totalPayments: string;
  @doc("Tổng GiaoDichVi HoanTien/ThanhCong có thoiGianHoanTat trong kỳ, VND nguyên dạng chuỗi; chỉ số riêng, không trừ khỏi totalPayments.") totalRefunds: string;
  walletBalances: WalletBalances;
}

model Operations {
  @doc("Mốc đầu UTC của kỳ đặt đơn; null nếu lấy từ khi bắt đầu vận hành.") from: utcDateTime | null;
  @doc("Mốc cuối UTC của kỳ đặt đơn, không bao gồm.") to: utcDateTime;
  @doc("Tổng DonHang đặt trong kỳ, không phải DonHangRieng.") totalOrders: int32;
  @doc("Số DonHang có trạng thái Huy và được đặt trong kỳ.") cancelledOrders: int32;
  @doc("Tỷ lệ đơn hủy trên tổng đơn, nằm trong [0, 1]; null khi không có đơn. Không phải phần trăm.") cancelRate: float64 | null;
}

model GrowthPoint {
  @doc("Mốc cuối UTC của kỳ, không bao gồm.") to: utcDateTime;
  @doc("Tổng tài khoản đã tạo trước mốc, không phân biệt trạng thái.") totalUsers: int32;
  @doc("Tổng cửa hàng đã tạo trước mốc, không phân biệt trạng thái.") totalStores: int32;
  @doc("Chỉ có giá trị tại mốc to hiện tại: tài khoản chưa từng đăng nhập hoặc lần đăng nhập cuối trước to trừ 6 tháng UTC. Mốc from trả null vì không có lịch sử đăng nhập để tái dựng.") inactiveUsers: int32 | null;
}

model Growth {
  @doc("Đầu kỳ UTC; mặc định 7 ngày trước thời điểm request.") from: utcDateTime;
  @doc("Cuối kỳ UTC, không bao gồm; mặc định thời điểm request.") to: utcDateTime;
  @doc("Hai snapshot đầu/cuối kỳ cho tổng người dùng/cửa hàng; inactiveUsers chỉ ở cuối kỳ hiện tại.") points: GrowthPoint[];
}

model RankedProduct {
  productId: string;
  name: string;
  @doc("Số lượng bán theo dòng ChiTietDonHang thuộc đơn ThanhCong; không trừ số lượng hoàn vì không có số lượng hoàn theo dòng.") unitsSold: int32;
}

model RankedStore {
  storeId: string;
  name: string;
  @doc("Tổng tiền hàng ròng theo VND nguyên dạng chuỗi; trừ hoàn tiền thành công quy về cửa hàng, không gồm phí vận chuyển.") netRevenue: string;
}

model Ranking {
  from: utcDateTime | null;
  to: utcDateTime;
  @doc("Tối đa 10 sản phẩm, xếp số lượng giảm dần rồi ID tăng dần.") products: RankedProduct[];
  @doc("Tối đa 10 cửa hàng, xếp doanh thu giảm dần rồi ID tăng dần.") stores: RankedStore[];
}

model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<500>;

interface Analytics {
  @doc("A-036 tổng đơn và trạng thái; A-037 lọc theo DonHang.thoiGianDat trong khoảng UTC [from, to). Chỉ QuanTriVien/NhanVienVanHanh được đọc.")
  @get @route("/overview") getOverview(...OverviewQuery): Overview | Failures;
  @doc("A-038 thống kê tài chính theo bộ lọc A-037; chỉ QuanTriVien/NhanVienVanHanh được đọc. Giao dịch thành công nhưng không có thoiGianHoanTat không được tính.")
  @get @route("/finance") getFinance(...OverviewQuery): Finance | Failures;
  @doc("A-039 thống kê vận hành theo DonHang.thoiGianDat trong kỳ A-037; chỉ QuanTriVien/NhanVienVanHanh được đọc.")
  @get @route("/operations") getOperations(...OverviewQuery): Operations | Failures;
  @doc("A-040 hai snapshot người dùng, cửa hàng và không đăng nhập 6 tháng tại đầu/cuối kỳ. Quyền như A-036; bỏ period mặc định khi không truyền query thì dùng last7Days.")
  @get @route("/growth") getGrowth(...OverviewQuery): Growth | Failures;
  @doc("A-041 xếp hạng đơn thanh toán thành công trong kỳ theo thời điểm hoàn tất; chỉ QuanTriVien/NhanVienVanHanh được đọc.")
  @get @route("/ranking") getRanking(...OverviewQuery): Ranking | Failures;
}
