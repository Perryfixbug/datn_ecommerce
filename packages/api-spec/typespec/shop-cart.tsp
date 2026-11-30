import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.ShopCart;
alias Account = Furniture.Shop.BuyerAccount;
alias Id = Account.AddressId;
alias CartErrors = Account.PrivateErrors | Account.Failure<400> | Account.Failure<409>;

@doc("Số tiền VND nguyên, biểu diễn bằng chuỗi thập phân.")
@pattern("^(0|[1-9][0-9]{0,14})$")
scalar Price extends string;

@doc("Số lượng trên một dòng giỏ; giới hạn thực tế là tồn kho khả dụng của biến thể.")
@minValue(1)
@maxValue(2147483647)
scalar CartQuantity extends int32;

@doc("Tình trạng dòng giỏ tại thời điểm đọc. ConHang: đủ tồn. KhongDuTon: tồn nhỏ hơn số lượng trong giỏ. HetHang: tồn bằng 0. NgungBan: sản phẩm/biến thể bị ẩn, khóa, xóa hoặc gian hàng không còn hoạt động.")
enum CartLineStatus {
  ConHang,
  KhongDuTon,
  HetHang,
  NgungBan,
}

model CartLine {
  @doc("ID dòng giỏ, mờ với client. Mỗi giỏ có tối đa một dòng cho một biến thể; đổi biến thể có thể đổi itemId.") itemId: Id;
  productId: Id;
  @doc("Mã sản phẩm công khai (SP…) dùng trên URL trình duyệt.") productCode: string;
  variantId: Id;
  @doc("Tên sản phẩm.") name: string;
  variantName: string;
  imageUrl: string | null;
  quantity: int32;
  @doc("Đơn giá áp dụng sau bậc giá sỉ khớp quantity (VND).") price: Price;
  @doc("Giá lẻ của biến thể (VND).") basePrice: Price;
  @doc("price × quantity (VND).") lineTotal: Price;
  @doc("Tồn kho khả dụng hiện tại; 0 khi NgungBan.") stock: int32;
  status: CartLineStatus;
  addedAt: utcDateTime;
}

@doc("Nhóm dòng giỏ theo gian hàng. Phí giao không tính ở giỏ; báo giá theo địa chỉ tại checkout (C-030).")
model CartGroup {
  storeId: Id;
  @doc("Mã gian hàng công khai (CH…) dùng trên URL trình duyệt.") storeCode: string;
  storeName: string;
  @doc("Sắp xếp theo thời điểm thêm mới nhất trước.") items: CartLine[];
}

model Cart {
  @doc("Nhóm theo gian hàng, gian hàng có dòng thêm gần nhất đứng trước. Giỏ trống trả groups rỗng.") groups: CartGroup[];
  @doc("Tổng số dòng trong giỏ.") itemCount: int32;
  @doc("Tổng số lượng các dòng.") totalQuantity: int32;
}

model CartItemInput {
  productId: Id;
  @doc("Biến thể phải thuộc productId.") variantId: Id;
  quantity: CartQuantity;
}

@doc("Cập nhật dòng giỏ: cần ít nhất một trường. quantity là giá trị tuyệt đối (C-026); variantId đổi phân loại cùng sản phẩm (C-027).")
model CartItemUpdate {
  quantity?: CartQuantity;
  variantId?: Id;
}

@route("/api/v1/cart")
@useAuth(BearerAuth)
interface ShopCart {
  @doc("C-025: giỏ hàng của người mua trong phiên.")
  @get getCart(): Cart | Account.PrivateErrors;

  @doc("C-023: thêm biến thể vào giỏ. Nếu đã có dòng cùng biến thể thì cộng dồn số lượng (R-21), nên gọi lặp sẽ cộng tiếp; không có khóa chống ghi trùng, client phải khóa nút trong lúc request đang chờ. Trả giỏ sau cập nhật.")
  @route("/items")
  @post addCartItem(@body body: CartItemInput): Cart | CartErrors;

  @doc("C-026, C-027: đổi số lượng hoặc biến thể của một dòng. Trả giỏ sau cập nhật.")
  @route("/items/{itemId}")
  @patch updateCartItem(@path itemId: Id, @body body: CartItemUpdate): Cart | CartErrors;

  @doc("C-028: xóa một dòng khỏi giỏ. Trả giỏ sau cập nhật.")
  @route("/items/{itemId}")
  @delete removeCartItem(@path itemId: Id): Cart | Account.Failure<400> | Account.PrivateErrors;
}
