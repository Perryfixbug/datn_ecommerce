import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import { ShopChatbotAskBody } from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { requireBuyer } from "../shop-orders/buyer-identity.js"
import { ChatbotService, type AskInput } from "./chatbot.service.js"

@Controller("chatbot")
@UseGuards(AccessTokenGuard)
export class ChatbotController {
  constructor(private readonly chatbot: ChatbotService) {}

  /** C-054: chỉ người mua đã đăng nhập; đơn hàng tra cứu theo tài khoản trong phiên. */
  @Post("messages")
  @HttpCode(200)
  ask(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(ShopChatbotAskBody)) body: AskInput
  ) {
    return this.chatbot.ask(requireBuyer(request), body)
  }
}
