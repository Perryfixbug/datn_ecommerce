import "@typespec/http";
import "./buyer-account.tsp";
import "./common/conventions.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopCatalog;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias PublicErrors = Account.Failure<400> | Account.Failure<404>;

@doc("Số tiền VND nguyên, biểu diễn bằng chuỗi thập phân.")
@pattern("^(0|[1-9][0-9]{0,14})$")
scalar Price extends string;

@doc("Cursor mờ do backend cấp, gắn với bộ lọc và thứ tự sắp xếp của lần gọi trước.")
@minLength(1)
@maxLength(512)
scalar Cursor extends string;

@doc("Số bản ghi mỗi trang, tối đa 60. Mặc định 30 cho tìm kiếm và danh sách (R-23); mục sản phẩm trang chủ gửi limit=8 và tải thêm 8 mỗi lần bằng cursor.")
@minValue(1)
@maxValue(60)
scalar PageSize extends int32;

@doc("Điểm đánh giá trung bình từ 1 đến 5, làm tròn một chữ số thập phân; null khi chưa có đánh giá.")
@minValue(0)
@maxValue(5)
scalar RatingAverage extends float64;

@doc("Tỷ lệ phản hồi theo phần trăm (0–100) theo công thức R-02; null khi mẫu số bằng 0.")
@minValue(0)
@maxValue(100)
scalar ResponseRate extends float64;

@doc("Trạng thái tồn kho dùng để lọc. Mặc định ConHang: ẩn sản phẩm hết hàng (R-17); HetHang chỉ trả sản phẩm hết hàng; TatCa trả cả hai.")
enum StockFilter {
  ConHang,
  HetHang,
  TatCa,
}

@doc("Thứ tự sắp xếp. relevance chỉ hợp lệ khi có từ khóa. Khi trùng giá trị sắp xếp, backend dùng productId giảm dần làm tiêu chí phụ ổn định.")
enum ProductSort {
  relevance,
  priceAsc,
  priceDesc,
  newest,
}

@doc("Bộ lọc dùng chung cho danh sách sản phẩm công khai (C-016, C-017, R-02, R-17).")
model ProductFilters {
  @query cursor?: Cursor;
  @query limit?: PageSize = 30;
  @doc("Danh mục sàn; bao gồm cả danh mục con.") @query categoryId?: Id;
  @doc("Giá thấp nhất (VND), so với giá thấp nhất của sản phẩm.") @query minPrice?: Price;
  @doc("Giá cao nhất (VND); phải lớn hơn hoặc bằng minPrice.") @query maxPrice?: Price;
  @doc("Mã tỉnh/thành của gian hàng, thuộc danh mục 34 đơn vị cấp tỉnh.") @query provinceCode?: Account.ProvinceCode;
  @query stockStatus?: StockFilter = StockFilter.ConHang;
  @doc("Chỉ lấy sản phẩm có điểm đánh giá trung bình (làm tròn một chữ số) từ N sao trở lên; sản phẩm chưa có đánh giá bị loại.")
  @query
  @minValue(1)
  @maxValue(5)
  minRating?: int32;
  @doc("\"true\": kèm số sản phẩm theo danh mục sàn và theo mức sao (facets) cho bộ lọc.")
  @query
  facets?: "true" | "false";
}

@doc("Thẻ sản phẩm công khai dùng ở trang chủ, tìm kiếm, gian hàng và gợi ý.")
model ProductCard {
  productId: Id;
  @doc("Mã sản phẩm công khai (SP…) dùng trên URL trình duyệt.") code: string;
  name: string;
  @doc("Ảnh đại diện; null khi sản phẩm chưa có ảnh hợp lệ.") image: string | null;
  @doc("Giá thấp nhất trong các biến thể đang bán (VND), chưa áp giá sỉ.") price: Price;
  @doc("Giá cao nhất trong các biến thể đang bán (VND).") maxPrice: Price;
  inStock: boolean;
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…) dùng trên URL trình duyệt.") storeCode: string;
  storeName: string;
  @doc("Tên tỉnh/thành của gian hàng.") provinceName: string;
  ratingAverage: RatingAverage | null;
  reviewCount: int32;
  @doc("Tổng số lượng đã bán từ các đơn shop Hoàn thành.") soldCount: int32;
}

model ProductPage {
  nextCursor: Cursor | null;
  @doc("Tổng số sản phẩm sau khi áp bộ lọc.") total: int32;
  items: ProductCard[];
  @doc("Chỉ có khi gửi facets=true.") facets?: ProductFacets;
}

@doc("Số sản phẩm theo danh mục sàn, tính cả danh mục con; áp mọi bộ lọc trừ danh mục.")
model CategoryFacet {
  categoryId: Id;
  count: int32;
}

@doc("Số sản phẩm có điểm trung bình từ minRating sao trở lên; áp mọi bộ lọc trừ số sao.")
model RatingFacet {
  @minValue(1) @maxValue(5) minRating: int32;
  count: int32;
}

@doc("Số đếm cho bộ lọc tìm kiếm: danh mục chỉ liệt kê mục có sản phẩm; mức sao từ 5 xuống 1.")
model ProductFacets {
  categories: CategoryFacet[];
  ratings: RatingFacet[];
}

@doc("Thẻ cửa hàng trong kết quả tìm kiếm (C-015). Chỉ gồm gian hàng đã duyệt và HoatDong; gian hàng TamDong/BiKhoa bị ẩn (R-23).")
model StoreCard {
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…) dùng trên URL trình duyệt.") code: string;
  name: string;
  imageUrl: string | null;
  provinceName: string;
  ratingAverage: RatingAverage | null;
  reviewCount: int32;
  responseRate: ResponseRate | null;
  @doc("Số sản phẩm đang hiển thị công khai.") productCount: int32;
}

model StorePage {
  nextCursor: Cursor | null;
  total: int32;
  items: StoreCard[];
}

model KeywordSuggestion {
  keyword: string;
}
model KeywordSuggestionList { items: KeywordSuggestion[]; }

@doc("Danh mục sàn công khai (nguồn A-017), dạng phẳng có parentId.")
model PublicCategory {
  categoryId: Id;
  parentId: Id | null;
  name: string;
}
model PublicCategoryList { items: PublicCategory[]; }

@doc("Danh mục sàn tham chiếu trong mục trang chủ.")
model HomepageCategoryRef {
  categoryId: Id;
  name: string;
}

@doc("Phần tử trang chủ đã xuất bản, chỉ gồm phần tử đang bật và nằm trong khung thời gian hiệu lực.")
model PublicHomepageItem {
  itemId: Id;
  kind: "banner" | "ad" | "category-section";
  title: string;
  imageUrl: string | null;
  @doc("Đường dẫn nội bộ khi bấm vào banner/quảng cáo.") targetUrl: string | null;
  @doc("Chỉ có giá trị với category-section; rỗng với banner/ad.") categories: HomepageCategoryRef[];
}

model PublicHomepage {
  @doc("Phiên bản cấu hình đã xuất bản; null khi chưa từng xuất bản.") publishedVersion: int32 | null;
  publishedAt: utcDateTime | null;
  @doc("Theo thứ tự quản trị đã sắp xếp.") items: PublicHomepageItem[];
}

model RecommendationList {
  @doc("Danh sách theo thứ tự xếp hạng; có thể rỗng.") items: ProductCard[];
}

@doc("Bậc giá sỉ theo số lượng của một biến thể.")
model PublicWholesaleTier {
  minQuantity: int32;
  @doc("Vắng mặt nghĩa là không giới hạn trên.") maxQuantity?: int32;
  unitPrice: Price;
}

model PublicVariant {
  variantId: Id;
  name: string;
  attributes: string;
  imageUrl: string | null;
  @doc("Giá lẻ (VND).") price: Price;
  @doc("Tồn kho khả dụng hiện tại.") stock: int32;
  wholesaleTiers: PublicWholesaleTier[];
}

model Specification {
  name: string;
  value: string;
}

@doc("Một nút breadcrumb: chỉ gồm các cấp danh mục sàn từ gốc tới danh mục của sản phẩm; không có danh mục shop (R-23).")
model BreadcrumbItem {
  categoryId: Id;
  name: string;
}

@doc("Thông tin gian hàng hiển thị trên trang chi tiết sản phẩm.")
model ProductStore {
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…) dùng trên URL trình duyệt.") code: string;
  name: string;
  imageUrl: string | null;
  provinceName: string;
  ratingAverage: RatingAverage | null;
  responseRate: ResponseRate | null;
}

model ProductDetail {
  productId: Id;
  @doc("Mã sản phẩm công khai (SP…) dùng trên URL trình duyệt.") code: string;
  name: string;
  description: string | null;
  @doc("Bộ ảnh sản phẩm theo thứ tự hiển thị.") images: string[];
  store: ProductStore;
  price: Price;
  maxPrice: Price;
  inStock: boolean;
  ratingAverage: RatingAverage | null;
  reviewCount: int32;
  soldCount: int32;
  tags: string[];
  specifications: Specification[];
  breadcrumb: BreadcrumbItem[];
  @doc("Chỉ gồm biến thể chưa xóa, kể cả biến thể hết hàng để hiển thị trạng thái.") variants: PublicVariant[];
}

@doc("Kết quả chọn biến thể và số lượng (C-022): đơn giá đã áp giá sỉ theo số lượng.")
model VariantQuote {
  productId: Id;
  variantId: Id;
  name: string;
  attributes: string;
  imageUrl: string | null;
  quantity: int32;
  @doc("Giá lẻ (VND).") price: Price;
  @doc("Đơn giá áp dụng sau bậc giá sỉ khớp số lượng (VND).") unitPrice: Price;
  @doc("unitPrice × quantity (VND).") lineTotal: Price;
  stock: int32;
  @doc("true khi quantity không vượt quá tồn kho.") available: boolean;
  wholesaleTiers: PublicWholesaleTier[];
}

@doc("Danh mục shop công khai, tối đa hai cấp (R-02).")
model PublicStoreCategory {
  categoryId: Id;
  parentId: Id | null;
  name: string;
  @doc("Số sản phẩm công khai còn hàng thuộc danh mục.") productCount: int32;
}

model PublicStoreAppearance {
  coverTemplate: string | null;
  coverImageUrl: string | null;
  bannerUrls: string[];
}

@doc("Trang cửa hàng công khai; chỉ trả khi gian hàng đã duyệt và HoatDong. Gian hàng TamDong/BiKhoa bị ẩn hoàn toàn và trả 404 (R-23).")
model PublicStore {
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…) dùng trên URL trình duyệt.") code: string;
  name: string;
  imageUrl: string | null;
  description: string | null;
  provinceName: string;
  @doc("Ngày mở cửa hàng (YYYY-MM-DD).") openedOn: plainDate;
  ratingAverage: RatingAverage | null;
  reviewCount: int32;
  responseRate: ResponseRate | null;
  productCount: int32;
  desktop: PublicStoreAppearance;
  mobile: PublicStoreAppearance;
  @doc("Tối đa bốn sản phẩm nổi bật còn công khai, theo cấu hình S-010.") featuredProducts: ProductCard[];
  categories: PublicStoreCategory[];
  @doc("Danh mục shop được chọn hiển thị nổi bật (S-011).") featuredCategoryIds: Id[];
}

@route("/api/v1/homepage")
interface ShopHomepage {
  @doc("C-012: cấu hình trang chủ đã xuất bản. Danh sách sản phẩm của trang chủ lấy từ listProducts với limit=8, tải thêm 8 mỗi lần (R-23).")
  @get getPublicHomepage(): PublicHomepage;
}

@route("/api/v1/categories")
interface PublicCategories {
  @doc("Danh mục sàn công khai cho điều hướng và bộ lọc.")
  @get listPublicCategories(): PublicCategoryList;
}

@route("/api/v1/products")
interface PublicProducts {
  @doc("C-012, C-016, C-017: duyệt sản phẩm công khai. Mặc định sort=newest, limit 30 (tối đa 60); trang chủ gửi limit=8. Không gồm sản phẩm của gian hàng TamDong/BiKhoa (R-17, R-23).")
  @get listProducts(...ProductFilters, @query sort?: ProductSort): ProductPage | Account.Failure<400>;

  @doc("C-013: sản phẩm gợi ý lai, mặc định 12 (R-23). Điểm gộp độ tương đồng nội dung, đồng tương tác có co (shrinkage) và độ phổ biến giảm theo thời gian; ngữ cảnh gồm sản phẩm đang xem, các sản phẩm vừa xem trong phiên và lịch sử của người mua đăng nhập. Sản phẩm trong ngữ cảnh bị loại khỏi kết quả.")
  @route("/recommendations")
  @useAuth(NoAuth | BearerAuth)
  @get listRecommendations(
    @doc("Sản phẩm đang xem làm ngữ cảnh chính.") @query productId?: Id,
    @doc("Tối đa 20 ID sản phẩm vừa xem trong phiên, mới nhất trước, phân tách bằng dấu phẩy.")
    @query
    @pattern("^[0-9]{1,19}(,[0-9]{1,19}){0,19}$")
    recentProductIds?: string,
    @query @minValue(1) @maxValue(30) limit?: int32 = 12,
  ): RecommendationList | Account.Failure<400> | Account.Failure<401>;

  @doc("C-013: ghi nhận một lượt xem sản phẩm cho gợi ý. Người mua đăng nhập được cộng lượt xem; khách hoặc vai trò khác nhận 204 mà không ghi gì. Sản phẩm không công khai trả 404.")
  @route("/{productId}/views")
  @useAuth(NoAuth | BearerAuth)
  @post recordProductView(@path productId: Id): Account.NoContent | PublicErrors | Account.Failure<401>;

  @doc("C-020: chi tiết sản phẩm công khai. Sản phẩm của gian hàng TamDong/BiKhoa trả 404 (R-23).")
  @route("/{productId}")
  @get getProductDetail(@path productId: Id): ProductDetail | PublicErrors;

  @doc("C-022: báo giá và kiểm tra tồn của một biến thể theo số lượng.")
  @route("/{productId}/variants/{variantId}")
  @get getVariantQuote(
    @path productId: Id,
    @path variantId: Id,
    @query @minValue(1) @maxValue(2147483647) quantity?: int32 = 1,
  ): VariantQuote | PublicErrors;
}

@route("/api/v1/products/by-code/{code}")
interface PublicProductsByCode {
  @doc("Chi tiết sản phẩm công khai theo mã sản phẩm cho URL trình duyệt (slug-tên-MÃ); cùng quy tắc hiển thị với getProductDetail, mã không phân biệt hoa thường. Sản phẩm không công khai hoặc của gian hàng TamDong/BiKhoa trả 404 (R-23).")
  @get getProductDetailByCode(@path code: Common.PublicCode): ProductDetail | PublicErrors;
}

@route("/api/v1/search")
interface CatalogSearch {
  @doc("C-015–C-017: tìm sản phẩm theo từ khóa. Mặc định sort=relevance, limit 30, tối đa 60 (R-23).")
  @get searchProducts(
    @query @minLength(1) @maxLength(200) @pattern("\\S") q: string,
    ...ProductFilters,
    @query sort?: ProductSort,
  ): ProductPage | Account.Failure<400>;

  @doc("C-015, C-016: tìm cửa hàng theo từ khóa, lọc theo tỉnh/thành.")
  @route("/stores")
  @get searchStores(
    @query @minLength(1) @maxLength(200) @pattern("\\S") q: string,
    @query provinceCode?: Account.ProvinceCode,
    @query cursor?: Cursor,
    @query limit?: PageSize = 30,
  ): StorePage | Account.Failure<400>;

  @doc("C-014: gợi ý từ khóa khi đang nhập, mặc định 8 (R-23).")
  @route("/suggestions")
  @get suggestKeywords(
    @query @minLength(1) @maxLength(100) @pattern("\\S") q: string,
    @query @minValue(1) @maxValue(10) limit?: int32 = 8,
  ): KeywordSuggestionList | Account.Failure<400>;
}

@route("/api/v1/stores/by-code/{code}")
interface PublicStoresByCode {
  @doc("Trang cửa hàng công khai theo mã gian hàng cho URL trình duyệt; cùng quy tắc với getPublicStore, mã không phân biệt hoa thường. Gian hàng không tồn tại, chưa duyệt, TamDong hoặc BiKhoa trả 404 (R-23).")
  @get getPublicStoreByCode(@path code: Common.PublicCode): PublicStore | PublicErrors;
}

@route("/api/v1/stores/{storeId}")
interface PublicStores {
  @doc("C-018: trang cửa hàng công khai. Gian hàng không tồn tại, chưa duyệt, TamDong hoặc BiKhoa trả 404 (R-23).")
  @get getPublicStore(@path storeId: Id): PublicStore | PublicErrors;

  @doc("C-018, C-019: sản phẩm của cửa hàng, lọc theo danh mục shop. Mặc định sort=newest. Gian hàng không công khai (gồm TamDong/BiKhoa) trả 404 (R-23).")
  @route("/products")
  @get listStoreProducts(
    @path storeId: Id,
    @doc("Danh mục shop; danh mục cấp 1 bao gồm sản phẩm của danh mục con.") @query shopCategoryId?: Id,
    @query cursor?: Cursor,
    @query limit?: PageSize = 30,
    @query minPrice?: Price,
    @query maxPrice?: Price,
    @query stockStatus?: StockFilter = StockFilter.ConHang,
    @query sort?: ProductSort,
  ): ProductPage | PublicErrors;
}
