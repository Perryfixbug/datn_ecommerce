import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  ReturnDisputesDecideReturnDisputeBody,
  ReturnDisputesDecideReturnDisputeParams,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { AdminReturnDisputesService } from "./admin-return-disputes.service.js"
import type { DecisionInput } from "./admin-return-disputes.service.js"
import { DisputePermissionsGuard } from "./dispute-permissions.guard.js"

@Controller("admin/return-disputes")
@UseGuards(AccessTokenGuard, DisputePermissionsGuard)
export class AdminReturnDisputesController {
  constructor(private readonly disputes: AdminReturnDisputesService) {}

  @Post(":disputeId/decision")
  @HttpCode(200)
  decide(
    @Param(new ZodValidationPipe(ReturnDisputesDecideReturnDisputeParams))
    params: z.infer<typeof ReturnDisputesDecideReturnDisputeParams>,
    @Body(new ZodValidationPipe(ReturnDisputesDecideReturnDisputeBody))
    body: DecisionInput,
    @Req() request: AuthRequest
  ) {
    return this.disputes.decide(params.disputeId, BigInt(request.user.id), body)
  }
}
