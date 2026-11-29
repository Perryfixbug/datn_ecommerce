import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  ShopConversationsListConversationsQueryParams,
  ShopConversationsListMessagesParams,
  ShopConversationsListMessagesQueryParams,
  ShopConversationsOpenConversationBody,
  ShopConversationsSendMessageBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  ShopMessagingService,
  type ContactInput,
  type ConversationQuery,
  type MessageQuery,
} from "./shop-messaging.service.js"

function buyerId(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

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
  ShopConversationsListConversationsQueryParams
)
const messageQuery = z.preprocess(
  queryValues,
  ShopConversationsListMessagesQueryParams
)

// Ràng buộc liên trường của ContactInput (C-049/C-050): đúng một trong storeId hoặc productId.
const contactBody = ShopConversationsOpenConversationBody.strict().refine(
  (body) => (body.storeId === undefined) !== (body.productId === undefined),
  { message: "Truyền đúng một trong storeId hoặc productId" }
)

type Params = z.infer<typeof ShopConversationsListMessagesParams>
type SendBody = z.infer<typeof ShopConversationsSendMessageBody>

@Controller("conversations")
@UseGuards(AccessTokenGuard)
export class ShopMessagingController {
  constructor(private readonly messaging: ShopMessagingService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(conversationQuery)) query: ConversationQuery
  ) {
    return this.messaging.list(buyerId(request), query)
  }

  @Post()
  async open(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: { status: (code: number) => unknown },
    @Body(new ZodValidationPipe(contactBody)) body: ContactInput
  ) {
    const result = await this.messaging.open(buyerId(request), body)
    response.status(result.created ? 201 : 200)
    return result.body
  }

  @Get(":conversationId/messages")
  messages(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopConversationsListMessagesParams))
    params: Params,
    @Query(new ZodValidationPipe(messageQuery)) query: MessageQuery
  ) {
    return this.messaging.messages(
      buyerId(request),
      params.conversationId,
      query
    )
  }

  @Post(":conversationId/read")
  @HttpCode(200)
  markRead(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopConversationsListMessagesParams))
    params: Params
  ) {
    return this.messaging.markRead(buyerId(request), params.conversationId)
  }

  @Post(":conversationId/messages")
  send(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopConversationsListMessagesParams))
    params: Params,
    @Body(new ZodValidationPipe(ShopConversationsSendMessageBody.strict()))
    body: SendBody
  ) {
    return this.messaging.send(
      buyerId(request),
      params.conversationId,
      body.content
    )
  }
}
