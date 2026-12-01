import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  SellerAutoReplyGetAutoReplyParams,
  SellerAutoReplySetAutoReplyBody,
  SellerConversationsListSellerConversationsParams,
  SellerConversationsListSellerConversationsQueryParams,
  SellerConversationsListSellerMessagesParams,
  SellerConversationsListSellerMessagesQueryParams,
  SellerConversationsSendSellerMessageBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import {
  SellerMessagingService,
  type AutoReplyInput,
  type SellerConversationQuery,
  type SellerMessageQuery,
} from "./seller-messaging.service.js"

// Query là chuỗi: chỉ chuyển số nguyên và đúng "true"/"false"; giá trị khác để schema từ chối.
function queryValues(value: unknown) {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
    query.limit = Number(query.limit)
  if (query.unread === "true") query.unread = true
  if (query.unread === "false") query.unread = false
  return query
}
const conversationQuery = z.preprocess(
  queryValues,
  SellerConversationsListSellerConversationsQueryParams.strict()
)
const messageQuery = z.preprocess(
  queryValues,
  SellerConversationsListSellerMessagesQueryParams.strict()
)

// Ràng buộc liên trường của AutoReplyInput (S-037): bật thì bắt buộc có message.
const autoReplyBody = SellerAutoReplySetAutoReplyBody.strict().refine(
  (body) => !body.enabled || body.message !== undefined,
  { message: "message bắt buộc khi enabled = true", path: ["message"] }
)

type StoreParams = z.infer<
  typeof SellerConversationsListSellerConversationsParams
>
type ConversationParams = z.infer<
  typeof SellerConversationsListSellerMessagesParams
>
type SendBody = z.infer<typeof SellerConversationsSendSellerMessageBody>
const conversationPipe = new ZodValidationPipe(
  SellerConversationsListSellerMessagesParams
)

/** S-034–S-036: hội thoại của gian hàng thuộc người bán; người bán không mở hội thoại mới. */
@Controller("seller/stores/:storeId/conversations")
@UseGuards(AccessTokenGuard)
export class SellerConversationsController {
  constructor(private readonly messaging: SellerMessagingService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(
      new ZodValidationPipe(SellerConversationsListSellerConversationsParams)
    )
    params: StoreParams,
    @Query(new ZodValidationPipe(conversationQuery))
    query: SellerConversationQuery
  ) {
    return this.messaging.list(
      sellerId(request),
      storeId(params.storeId),
      query
    )
  }

  @Get(":conversationId/messages")
  messages(
    @Req() request: AuthRequest,
    @Param(conversationPipe) params: ConversationParams,
    @Query(new ZodValidationPipe(messageQuery)) query: SellerMessageQuery
  ) {
    return this.messaging.messages(
      sellerId(request),
      storeId(params.storeId),
      params.conversationId,
      query
    )
  }

  @Post(":conversationId/read")
  @HttpCode(200)
  markRead(
    @Req() request: AuthRequest,
    @Param(conversationPipe) params: ConversationParams
  ) {
    return this.messaging.markRead(
      sellerId(request),
      storeId(params.storeId),
      params.conversationId
    )
  }

  @Post(":conversationId/messages")
  send(
    @Req() request: AuthRequest,
    @Param(conversationPipe) params: ConversationParams,
    @Body(
      new ZodValidationPipe(SellerConversationsSendSellerMessageBody.strict())
    )
    body: SendBody
  ) {
    return this.messaging.send(
      sellerId(request),
      storeId(params.storeId),
      params.conversationId,
      body.content
    )
  }
}

/** S-037: cấu hình trả lời tự động theo từng gian hàng (R-18, R-23). */
@Controller("seller/stores/:storeId/auto-reply")
@UseGuards(AccessTokenGuard)
export class SellerAutoReplyController {
  constructor(private readonly messaging: SellerMessagingService) {}

  @Get()
  get(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(SellerAutoReplyGetAutoReplyParams))
    params: z.infer<typeof SellerAutoReplyGetAutoReplyParams>
  ) {
    return this.messaging.getAutoReply(
      sellerId(request),
      storeId(params.storeId)
    )
  }

  @Put()
  set(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(SellerAutoReplyGetAutoReplyParams))
    params: z.infer<typeof SellerAutoReplyGetAutoReplyParams>,
    @Body(new ZodValidationPipe(autoReplyBody)) body: AutoReplyInput
  ) {
    return this.messaging.setAutoReply(
      sellerId(request),
      storeId(params.storeId),
      body
    )
  }
}
