import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import { UploadsCreateUploadSignatureBody } from "../../../../../packages/api-contract/src/generated/admin.js"
import { ShopUploadsCreateUploadSignatureBody } from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  HomepagePermissionsGuard,
  RequireHomepagePermission,
} from "../homepage/homepage-permissions.guard.js"
import {
  type AdminUploadRequest,
  type ShopUploadRequest,
  UploadsService,
} from "./uploads.service.js"

/** POST /api/v1/uploads/signature cho người mua và người bán. */
@Controller("uploads")
@UseGuards(AccessTokenGuard)
export class ShopUploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post("signature")
  @HttpCode(200)
  sign(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(ShopUploadsCreateUploadSignatureBody.strict()))
    body: ShopUploadRequest
  ) {
    return this.uploads.signForShop(request.user, body)
  }
}

/** POST /api/v1/admin/uploads/signature: ảnh trang chủ, cần quyền sửa trang chủ. */
@Controller("admin/uploads")
@UseGuards(AccessTokenGuard, HomepagePermissionsGuard)
export class AdminUploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post("signature")
  @HttpCode(200)
  @RequireHomepagePermission("edit")
  sign(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(UploadsCreateUploadSignatureBody.strict()))
    body: AdminUploadRequest
  ) {
    return this.uploads.signForAdmin(request.user, body)
  }
}
