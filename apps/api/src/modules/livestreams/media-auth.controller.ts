import { Body, Controller, HttpCode, Post, Query } from "@nestjs/common"
import type { z } from "zod"
import {
  MediaAuthAuthorizeBody,
  MediaAuthAuthorizeQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { MediaAuthService, type MediaAuthInput } from "./media-auth.service.js"

const authQuery = new ZodValidationPipe(MediaAuthAuthorizeQueryParams)
const authBody = new ZodValidationPipe(MediaAuthAuthorizeBody)

/** Hook xác thực MediaMTX gọi (không dùng phiên người dùng, bảo vệ bằng secret). */
@Controller("media")
export class MediaAuthController {
  constructor(private readonly auth: MediaAuthService) {}

  @Post("auth")
  @HttpCode(200)
  async authorize(
    @Query(authQuery) query: z.infer<typeof MediaAuthAuthorizeQueryParams>,
    @Body(authBody) body: MediaAuthInput
  ) {
    await this.auth.authorize(query.secret, body)
  }
}
