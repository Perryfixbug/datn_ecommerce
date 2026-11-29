import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;
namespace AdminModeration;
@pattern("^[1-9][0-9]{0,18}$")
scalar ProductId extends string;
alias ModerationStatus = "ChoDuyet" | "DaDuyet" | "TuChoi";
model ModerationQuery {
  @query cursor?: ProductId;
  @query @minValue(1) @maxValue(100) limit?: int32 = 20;
  @query @minLength(1) @maxLength(100) @pattern("\\S") search?: string;
  @query storeId?: ProductId;
  @doc("Trạng thái kiểm duyệt cũ, giữ để tương thích; theo R-08 sản phẩm mới không qua duyệt nên mặc định ChoDuyet cần rà lại khi sửa handler.")
  @query status?: ModerationStatus = "ChoDuyet";
}
model ProductSummary {
  productId: ProductId;
  code: string | null;
  name: string;
  image: string | null;
  storeId: ProductId;
  storeName: string;
  categoryId: ProductId;
  categoryName: string;
  visibility: "Hien" | "An" | "Khoa";
  moderationStatus: ModerationStatus;
  version: int32;
  createdAt: utcDateTime;
}
model Variant {
  variantId: ProductId;
  name: string;
  attributes: string;
  image: string | null;
  @doc("Giá nguyên đồng VND, biểu diễn chuỗi để bảo toàn Decimal.")
  price: Common.VndAmount;
  stock: int32;
}
model ProductDetail extends ProductSummary {
  description: string | null;
  classification: string | null;
  updatedAt: utcDateTime;
  rejectionReason: string | null;
  reviewedAt: utcDateTime | null;
  variants: Variant[];
}
model Failure<Code extends int32> {
  @statusCode statusCode: Code;
  @body body: Common.ErrorResponse;
}
alias Failures = Failure<400> | Failure<401> | Failure<403> | Failure<404> | Failure<409> | Failure<500>;
@doc("R-08: sản phẩm đăng bán không qua duyệt thủ công; chỉ giữ tra cứu chỉ đọc A-013/A-014, vi phạm xử lý qua báo cáo sản phẩm và khóa (A-034).")
interface ProductModeration {
  @get listProductModeration(...ModerationQuery): Common.ListResponse<ProductSummary> | Failures;
  @get @route("/{productId}") getProductModeration(@path productId: ProductId): ProductDetail | Failures;
}
