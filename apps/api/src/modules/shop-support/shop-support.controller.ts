import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  ShopSupportCasesAddCaseEvidenceBody,
  ShopSupportCasesGetSupportCaseByCodeParams,
  ShopSupportCasesGetSupportCaseParams,
  ShopSupportCasesListSupportCasesQueryParams,
  ShopSupportSubmissionsCreateComplaintBody,
  ShopSupportSubmissionsCreateReportBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  ShopSupportService,
  type CaseQuery,
  type ComplaintInput,
  type EvidenceInput,
  type ReportInput,
} from "./shop-support.service.js"

function buyerId(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

const caseQuery = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
    query.limit = Number(query.limit)
  return query
}, ShopSupportCasesListSupportCasesQueryParams)

// Ràng buộc liên trường của EvidenceInput: cần ít nhất note hoặc một URL.
const evidenceBody = ShopSupportCasesAddCaseEvidenceBody.strict().refine(
  (body) => body.note !== undefined || (body.evidenceUrls?.length ?? 0) > 0,
  { message: "Cần ít nhất một trong note hoặc evidenceUrls" }
)

type Params = z.infer<typeof ShopSupportCasesGetSupportCaseParams>

@Controller()
@UseGuards(AccessTokenGuard)
export class ShopSupportSubmissionsController {
  constructor(private readonly support: ShopSupportService) {}

  @Post("reports")
  createReport(
    @Req() request: AuthRequest,
    @Body(
      new ZodValidationPipe(ShopSupportSubmissionsCreateReportBody.strict())
    )
    body: ReportInput
  ) {
    return this.support.createReport(buyerId(request), body)
  }

  @Post("complaints")
  createComplaint(
    @Req() request: AuthRequest,
    @Body(
      new ZodValidationPipe(ShopSupportSubmissionsCreateComplaintBody.strict())
    )
    body: ComplaintInput
  ) {
    return this.support.createComplaint(buyerId(request), body)
  }
}

@Controller("support/cases")
@UseGuards(AccessTokenGuard)
export class ShopSupportCasesController {
  constructor(private readonly support: ShopSupportService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(caseQuery)) query: CaseQuery
  ) {
    return this.support.list(buyerId(request), query)
  }

  // Hai đoạn path nên không trùng /:caseId; khai báo trước để thứ tự route rõ ràng.
  @Get("by-code/:caseCode")
  detailByCode(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopSupportCasesGetSupportCaseByCodeParams))
    params: z.infer<typeof ShopSupportCasesGetSupportCaseByCodeParams>
  ) {
    return this.support.detailByCode(buyerId(request), params.caseCode)
  }

  @Get(":caseId")
  detail(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopSupportCasesGetSupportCaseParams))
    params: Params
  ) {
    return this.support.detail(buyerId(request), params.caseId)
  }

  @Post(":caseId/evidence")
  addEvidence(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopSupportCasesGetSupportCaseParams))
    params: Params,
    @Body(new ZodValidationPipe(evidenceBody)) body: EvidenceInput
  ) {
    return this.support.addEvidence(buyerId(request), params.caseId, body)
  }
}
