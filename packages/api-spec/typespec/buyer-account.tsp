import "@typespec/http";
import "./common/conventions.tsp";
using TypeSpec.Http;

namespace Furniture.Shop.BuyerAccount;
model Failure<Code extends int32> { @statusCode statusCode: Code; @body body: Common.ErrorResponse; }
alias PrivateErrors = Failure<401> | Failure<403> | Failure<404>;

model RegisterInput {
  @format("email") @maxLength(255) email: string;
  @pattern("^0[0-9]{9}$") phone: string;
  @minLength(8) @maxLength(128) password: string;
}
model Created { @statusCode statusCode: 201; @body body: Common.AuthUser; }
@route("/api/v1/auth/register")
@post op registerBuyer(@body body: RegisterInput): Created | Failure<400> | Failure<409>;

model Profile { id: Common.ApiId; name: string; email: string; phone: string; }
model ProfileUpdate {
  @minLength(1) @maxLength(100) @pattern("\\S") name: string;
}
model Address { addressId: Common.ApiId; recipientName: string; address: string; phone: string; isDefault: boolean; provinceCode?: ProvinceCode; wardCode?: WardCode; detail?: string; type?: string; }
model AddressBook { items: Address[]; }
model PasswordChange {
  @minLength(1) @maxLength(128) currentPassword: string;
  @minLength(8) @maxLength(128) newPassword: string;
  @minLength(8) @maxLength(128) confirmPassword: string;
}
model NoContent { @statusCode statusCode: 204; }
@pattern("^[1-9][0-9]{0,18}$")
scalar AddressId extends string;
@route("/api/v1/me")
@useAuth(BearerAuth)
interface BuyerProfile {
  @get getProfile(): Profile | PrivateErrors;
  @patch updateProfile(@body body: ProfileUpdate): Profile | Failure<400> | PrivateErrors;
  @post @route("/addresses") createAddress(@body body: AddressInput): AddressCreated | Failure<400> | Failure<409> | PrivateErrors;
  @patch @route("/addresses/{addressId}") updateAddress(@path addressId: AddressId, @body body: AddressInput): Address | Failure<400> | PrivateErrors;
  @get @route("/addresses") listAddresses(): AddressBook | PrivateErrors;
  @post @route("/addresses/{addressId}/default") setDefaultAddress(@path addressId: AddressId): Address | Failure<400> | Failure<409> | PrivateErrors;
  @delete @route("/addresses/{addressId}") deleteAddress(@path addressId: AddressId): NoContent | Failure<400> | Failure<409> | PrivateErrors;
  @post @route("/password") changePassword(@body body: PasswordChange): NoContent | Failure<400> | Failure<409> | PrivateErrors;
}
model RecoveryInput {
  @format("email") @maxLength(255) email: string;
}
model ResetInput {
  @format("email") @maxLength(255) email: string;
  @pattern("^[0-9]{6}$") otp: string;
  @minLength(8) @maxLength(128) newPassword: string;
  @minLength(8) @maxLength(128) confirmPassword: string;
}
model Accepted { @statusCode statusCode: 202; }
@route("/api/v1/auth/password-recovery")
@post op requestPasswordRecovery(@body body: RecoveryInput): Accepted | Failure<400> | Failure<503>;
@route("/api/v1/auth/password-reset")
@post op resetPassword(@body body: ResetInput): NoContent | Failure<400> | Failure<409>;

@pattern("^[0-9]{2}$") scalar ProvinceCode extends string;
@pattern("^[0-9]{5}$") scalar WardCode extends string;
model AddressInput {
  @minLength(1) @maxLength(100) @pattern("\\S") recipientName: string;
  @pattern("^0[0-9]{9}$") phone: string;
  provinceCode: ProvinceCode;
  wardCode: WardCode;
  @minLength(1) @maxLength(255) @pattern("\\S") detail: string;
  type: "NhaRieng" | "VanPhong";
}
model AddressCreated { @statusCode statusCode: 201; @body body: Address; }
model AdministrativeUnit { code: string; name: string; }
model AdministrativeUnits { items: AdministrativeUnit[]; }
@route("/api/v1/locations/provinces")
interface BuyerLocations {
  @get listProvinces(): AdministrativeUnits;
  @get @route("/{provinceCode}/wards") listWards(@path provinceCode: ProvinceCode): AdministrativeUnits | Failure<400> | Failure<404>;
}
