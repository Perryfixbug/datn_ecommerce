import "@typespec/http";
import "./buyer-account.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.SellerAccount;
alias Account = Furniture.Shop.BuyerAccount;

@route("/api/v1/seller/auth")
interface SellerAuth {
  @post @route("/register") register(@body body: Account.RegisterInput): Account.Created | Account.Failure<400> | Account.Failure<409>;
  @post @route("/password-recovery") recover(@body body: Account.RecoveryInput): Account.Accepted | Account.Failure<400> | Account.Failure<503>;
  @post @route("/password-reset") reset(@body body: Account.ResetInput): Account.NoContent | Account.Failure<400> | Account.Failure<409>;
}

@route("/api/v1/seller/me")
@useAuth(BearerAuth)
interface SellerProfile {
  @get getProfile(): Account.Profile | Account.PrivateErrors;
  @patch updateProfile(@body body: Account.ProfileUpdate): Account.Profile | Account.Failure<400> | Account.PrivateErrors;
  @post @route("/password") changePassword(@body body: Account.PasswordChange): Account.NoContent | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
model SubmittedStore {
  storeId: Common.ApiId;
  verificationStatus: "ChoDuyet";
  @format("date-time") submittedAt: string;
}
@route("/api/v1/seller/stores/{storeId}/submission")
@useAuth(BearerAuth)
interface SellerStoreSubmission {
  @post submit(@path storeId: Account.AddressId): SubmittedStore | Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
}
@maxLength(255) @pattern("^(?!.*\\x5c)(https://[^/\\s]+/|/(?!/))[^\\s]*$") scalar StoreMediaUrl extends string;
model StoreSummary {
  storeId: Common.ApiId;
  name: string;
  code: string | null;
  province: string;
  status: "HoatDong" | "TamDong" | "BiKhoa";
  verificationStatus: "ChuaNop" | "ChoDuyet" | "DaXacMinh" | "TuChoi";
}
model StoreList { items: StoreSummary[]; total: int32; }
model StoreDetails extends StoreSummary {
  imageUrl: string | null;
  description: string | null;
  ward: string;
  address: string;
  phone: string;
  rejectionReason: string | null;
}
model StoreUpdate {
  @minLength(1) @maxLength(100) @pattern("\\S") name?: string;
  @maxLength(2000) description?: string | null;
  imageUrl?: StoreMediaUrl | null;
}
model DeviceAppearance {
  @minLength(1) @maxLength(50) @pattern("^[A-Za-z0-9_-]+$") coverTemplate?: string | null;
  coverImageUrl?: StoreMediaUrl | null;
  @maxItems(10) bannerUrls?: StoreMediaUrl[];
  @maxItems(4) featuredProductIds?: Account.AddressId[];
}
model StoreAppearanceUpdate { desktop?: DeviceAppearance; mobile?: DeviceAppearance; }
model StoreCategories { @maxItems(100) categoryIds: Account.AddressId[]; }
model StoreAppearance {
  desktop: DeviceAppearance;
  mobile: DeviceAppearance;
  categoryIds: Account.AddressId[];
}
alias StoreMutationErrors = Account.Failure<400> | Account.Failure<409> | Account.PrivateErrors;
@route("/api/v1/seller/stores")
@useAuth(BearerAuth)
interface SellerStores {
  @get list(): StoreList | Account.PrivateErrors;
  @get @route("/{storeId}") getStore(@path storeId: Account.AddressId): StoreDetails | Account.Failure<400> | Account.PrivateErrors;
  @patch @route("/{storeId}") updateStore(@path storeId: Account.AddressId, @body body: StoreUpdate): StoreDetails | StoreMutationErrors;
  @get @route("/{storeId}/appearance") getAppearance(@path storeId: Account.AddressId): StoreAppearance | Account.Failure<400> | Account.PrivateErrors;
  @patch @route("/{storeId}/appearance") updateAppearance(@path storeId: Account.AddressId, @body body: StoreAppearanceUpdate): StoreAppearance | StoreMutationErrors;
  @patch @route("/{storeId}/appearance/categories") updateCategories(@path storeId: Account.AddressId, @body body: StoreCategories): StoreCategories | StoreMutationErrors;
}
