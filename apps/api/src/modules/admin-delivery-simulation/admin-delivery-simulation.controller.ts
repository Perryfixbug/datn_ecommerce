import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  DeliverySimulationDeliverShippingOrderParams,
  DeliverySimulationListShippingOrdersQueryParams,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { storeId } from "../../common/store-id.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import {
  AdminDeliverySimulationService,
  type ShippingOrderQuery,
} from "./admin-delivery-simulation.service.js"
import { DeliverySimulationPermissionsGuard } from "./delivery-simulation-permissions.guard.js"

// Chỉ chuyển biểu diễn query HTTP; ràng buộc vẫn lấy từ schema generated.
const querySchema = z
  .preprocess((value) => {
    if (typeof value !== "object" || value === null) return value
    const query = { ...value } as Record<string, unknown>
    if (typeof query.limit === "string") query.limit = Number(query.limit)
    if (typeof query.q === "string") {
      query.q = query.q.trim()
      if (!query.q) delete query.q
    }
    return query
  }, DeliverySimulationListShippingOrdersQueryParams)
  .superRefine((query, context) => {
    if (!Number.isInteger(query.limit))
      context.addIssue({
        code: "custom",
        path: ["limit"],
        message: "limit phải là số nguyên",
      })
  })
type Params = z.infer<typeof DeliverySimulationDeliverShippingOrderParams>

@Controller("admin/delivery-simulation")
@UseGuards(AccessTokenGuard, DeliverySimulationPermissionsGuard)
export class AdminDeliverySimulationController {
  constructor(private readonly simulation: AdminDeliverySimulationService) {}

  @Get("status")
  status() {
    return this.simulation.status()
  }

  @Get("orders")
  list(@Query(new ZodValidationPipe(querySchema)) query: ShippingOrderQuery) {
    return this.simulation.list(query)
  }

  @Post("orders/:orderId/stores/:storeId/deliver")
  @HttpCode(200)
  deliver(
    @Param(new ZodValidationPipe(DeliverySimulationDeliverShippingOrderParams))
    params: Params
  ) {
    return this.simulation.deliver({
      idDonHang: storeId(params.orderId),
      idCuaHang: storeId(params.storeId),
    })
  }
}
