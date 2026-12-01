import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerOwnerProfileGetOwnerProfileResponse,
  SellerOwnerProfileUpdateOwnerProfileBody,
  SellerStoresCreateBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import {
  type CloudinaryConfig,
  normalizeStoredUrl,
  signNullableDeliveryUrl,
} from "../../common/cloudinary-url.js"
import { mediaPaths } from "../../common/media-path.js"
import type { MediaMove, MediaResolver } from "../media/media.service.js"

// Hồ sơ chủ cửa hàng (thuế, CCCD hai mặt) lưu ở NguoiBan, dùng chung mọi cửa
// hàng của người bán (đặc tả 1.75). Không bao giờ trả số CCCD đầy đủ.

export type OwnerProfileInput = z.infer<
  typeof SellerOwnerProfileUpdateOwnerProfileBody
>
type Db = Pick<Prisma.TransactionClient, "nguoiBan" | "cuaHang">

/** Ràng buộc liên trường TypeSpec chưa biểu diễn được: tên doanh nghiệp và mã số thuế theo loại thuế. */
function refineOwnerProfile(
  value: OwnerProfileInput,
  context: z.RefinementCtx,
  path: string[] = []
) {
  if (value.taxType === "DoanhNghiep" && !value.companyName)
    context.addIssue({
      code: "custom",
      path: [...path, "companyName"],
      message: "Doanh nghiệp cần tên doanh nghiệp",
    })
  if (value.taxType !== "CaNhan" && !value.taxCode)
    context.addIssue({
      code: "custom",
      path: [...path, "taxCode"],
      message: "Hộ kinh doanh và doanh nghiệp cần mã số thuế",
    })
}

/** Body PUT /seller/owner-profile: schema sinh từ TypeSpec, chặn trường lạ và kiểm tra liên trường. */
export const ownerProfileBody =
  SellerOwnerProfileUpdateOwnerProfileBody.strict().superRefine(
    (value, context) => refineOwnerProfile(value, context)
  )

const { store, owner } = SellerStoresCreateBody.shape
/** Body POST /seller/stores: như schema sinh, chặn trường lạ ở mọi cấp. */
export const storeRegistrationBody = SellerStoresCreateBody.strict()
  .extend({
    store: store.strict().extend({ address: store.shape.address.strict() }),
    owner: owner.unwrap().strict().optional(),
  })
  .superRefine((value, context) => {
    if (value.owner) refineOwnerProfile(value.owner, context, ["owner"])
  })
export type StoreRegistrationInput = z.infer<typeof storeRegistrationBody>

const ownerSelect = {
  soCCCD: true,
  matTruocCCCD: true,
  matSauCCCD: true,
  loaiThue: true,
  tenDoanhNghiep: true,
  maSoThue: true,
} satisfies Prisma.NguoiBanSelect
type OwnerRow = Prisma.NguoiBanGetPayload<{ select: typeof ownerSelect }>

export type OwnerState = { row: OwnerRow; completed: boolean; locked: boolean }

/** Số CCCD che, chỉ giữ 4 số cuối. */
export function maskIdNumber(value: string | null) {
  return value
    ? "*".repeat(Math.max(value.length - 4, 0)) + value.slice(-4)
    : null
}

/**
 * Đọc hồ sơ chủ của người bán đang hoạt động. Hồ sơ khóa khi đã đủ và người bán
 * có cửa hàng DaXacMinh; hồ sơ cũ còn thiếu vẫn được bổ sung một lần.
 */
export async function readOwnerProfile(
  db: Db,
  seller: bigint
): Promise<OwnerState> {
  const row = await db.nguoiBan.findFirst({
    where: { idNguoiBan: seller, nguoiDung: { trangThai: "HoatDong" } },
    select: ownerSelect,
  })
  if (!row)
    throw new NotFoundException({
      code: "NOT_FOUND",
      message: "Không tìm thấy hồ sơ người bán",
    })
  const completed = Boolean(
    row.soCCCD && row.matTruocCCCD && row.matSauCCCD && row.loaiThue
  )
  const locked =
    completed &&
    (await db.cuaHang.count({
      where: { idNguoiBan: seller, trangThaiXacMinh: "DaXacMinh" },
    })) > 0
  return { row, completed, locked }
}

/**
 * Hồ sơ chủ trả cho chính người bán. Ảnh CCCD Cloudinary riêng tư (authenticated)
 * được ký URL để xem được; URL khác giữ nguyên.
 */
export function ownerProfileView(
  { row, completed, locked }: OwnerState,
  cloudinary: CloudinaryConfig | null
) {
  return SellerOwnerProfileGetOwnerProfileResponse.parse({
    completed,
    locked,
    taxType: row.loaiThue,
    companyName: row.tenDoanhNghiep,
    taxCode: row.maSoThue,
    idNumberMasked: maskIdNumber(row.soCCCD),
    idFrontUrl: signNullableDeliveryUrl(row.matTruocCCCD, cloudinary),
    idBackUrl: signNullableDeliveryUrl(row.matSauCCCD, cloudinary),
  })
}

/** Ảnh CCCD tải tạm chuyển vào anha/nguoi-ban/<id>/cccd-mat-truoc|cccd-mat-sau. */
export function ownerMediaMoves(
  seller: bigint,
  owner: OwnerProfileInput | undefined
): MediaMove[] {
  if (!owner) return []
  const base = mediaPaths.identity(seller.toString())
  return [
    { url: owner.idFrontUrl, to: `${base}/cccd-mat-truoc` },
    { url: owner.idBackUrl, to: `${base}/cccd-mat-sau` },
  ]
}

export function resolveOwnerMedia(
  owner: OwnerProfileInput | undefined,
  resolve: MediaResolver
) {
  return owner
    ? {
        ...owner,
        idFrontUrl: resolve(owner.idFrontUrl),
        idBackUrl: resolve(owner.idBackUrl),
      }
    : undefined
}

export function ownerProfileRequired(): never {
  throw new BadRequestException({
    code: "OWNER_PROFILE_REQUIRED",
    message: "Cần bổ sung thông tin thuế và ảnh CCCD hai mặt của chủ cửa hàng",
  })
}

/** Số CCCD hoặc mã số thuế đã thuộc người bán khác; null khi không trùng. */
async function takenBy(
  db: Pick<Prisma.TransactionClient, "nguoiBan">,
  seller: bigint,
  input: OwnerProfileInput
) {
  const other = await db.nguoiBan.findFirst({
    where: {
      idNguoiBan: { not: seller },
      OR: [
        { soCCCD: input.idNumber },
        ...(input.taxCode ? [{ maSoThue: input.taxCode }] : []),
      ],
    },
    select: { soCCCD: true },
  })
  if (!other) return null
  return other.soCCCD === input.idNumber ? "OWNER_ID_TAKEN" : "TAX_CODE_TAKEN"
}

function taken(code: "OWNER_ID_TAKEN" | "TAX_CODE_TAKEN"): never {
  throw new ConflictException({
    code,
    message:
      code === "OWNER_ID_TAKEN"
        ? "Số CCCD đã được dùng cho tài khoản người bán khác"
        : "Mã số thuế đã được dùng cho tài khoản người bán khác",
  })
}

/**
 * Ánh xạ P2002 (uq_nguoiban_socccd/uq_nguoiban_masothue) khi hai người bán ghi
 * cùng lúc: đọc lại ngoài giao dịch đã hủy để trả mã lỗi rõ ràng.
 */
export async function throwIfOwnerTaken(
  db: Pick<Prisma.TransactionClient, "nguoiBan">,
  seller: bigint,
  input: OwnerProfileInput | undefined
) {
  const code = input ? await takenBy(db, seller, input) : null
  if (code) taken(code)
}

/** Ghi đè hồ sơ chủ trong giao dịch của bên gọi; 409 khi đã khóa hoặc trùng người khác. */
export async function saveOwnerProfile(
  tx: Db,
  seller: bigint,
  input: OwnerProfileInput,
  state: OwnerState,
  now: Date
) {
  if (state.locked)
    throw new ConflictException({
      code: "OWNER_PROFILE_LOCKED",
      message:
        "Hồ sơ chủ đã được xác minh cùng cửa hàng nên không thể thay đổi",
    })
  const code = await takenBy(tx, seller, input)
  if (code) taken(code)
  const row = await tx.nguoiBan.update({
    where: { idNguoiBan: seller },
    data: {
      loaiThue: input.taxType,
      tenDoanhNghiep: input.companyName?.trim() || null,
      maSoThue: input.taxCode || null,
      soCCCD: input.idNumber,
      // Form điền sẵn gửi lại URL có chữ ký: bỏ chữ ký để lưu URL gốc.
      matTruocCCCD: normalizeStoredUrl(input.idFrontUrl),
      matSauCCCD: normalizeStoredUrl(input.idBackUrl),
      updatedAt: now,
    },
    select: ownerSelect,
  })
  return { row, completed: true, locked: false } satisfies OwnerState
}
