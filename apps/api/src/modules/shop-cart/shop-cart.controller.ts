import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  ShopCartAddCartItemBody,
  ShopCartRemoveCartItemParams,
  ShopCartUpdateCartItemBody,
  ShopCartUpdateCartItemParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as checkId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { ShopCartService } from "./shop-cart.service.js"

const addBody = ShopCartAddCartItemBody.strict().extend({
  quantity: ShopCartAddCartItemBody.shape.quantity.int(),
})
// Ràng buộc "cần ít nhất một trường" chỉ nằm trong mô tả hợp đồng, chưa sinh thành schema.
const updateBody = ShopCartUpdateCartItemBody.strict()
  .extend({
    quantity: ShopCartUpdateCartItemBody.shape.quantity
      .unwrap()
      .int()
      .optional(),
  })
  .refine(
    (body) => body.quantity !== undefined || body.variantId !== undefined,
    "Cần gửi quantity hoặc variantId"
  )

function buyerId(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

@Controller("cart")
@UseGuards(AccessTokenGuard)
export class ShopCartController {
  constructor(private readonly service: ShopCartService) {}

  @Get()
  cart(@Req() request: AuthRequest) {
    return this.service.cart(buyerId(request))
  }

  @Post("items")
  @HttpCode(200)
  add(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(addBody)) body: z.infer<typeof addBody>
  ) {
    const buyer = buyerId(request)
    checkId(body.productId)
    checkId(body.variantId)
    return this.service.add(buyer, body)
  }

  @Patch("items/:itemId")
  update(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopCartUpdateCartItemParams))
    { itemId }: z.infer<typeof ShopCartUpdateCartItemParams>,
    @Body(new ZodValidationPipe(updateBody)) body: z.infer<typeof updateBody>
  ) {
    const buyer = buyerId(request)
    if (body.variantId) checkId(body.variantId)
    return this.service.update(buyer, checkId(itemId), body)
  }

  @Delete("items/:itemId")
  remove(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopCartRemoveCartItemParams))
    { itemId }: z.infer<typeof ShopCartRemoveCartItemParams>
  ) {
    return this.service.remove(buyerId(request), checkId(itemId))
  }
}
