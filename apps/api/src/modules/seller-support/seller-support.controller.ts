import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  SellerSupportCasesAddSellerCaseEvidenceBody,
  SellerSupportCasesGetSellerCaseParams,
  SellerSupportCasesListSellerCasesParams,
  SellerSupportCasesListSellerCasesQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import {
  SellerSupportService,
  type SellerCaseQuery,
  type SellerEvidenceInput,
} from "./seller-support.service.js"

// Query là chuỗi: chỉ chuyển limit là số nguyên; giá trị khác để schema từ chối.
const listQuery = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
    query.limit = Number(query.limit)
  return query
}, SellerSupportCasesListSellerCasesQueryParams.strict())

// Ràng buộc liên trường của EvidenceInput: cần ít nhất note hoặc evidenceUrls không rỗng.
const sellerEvidenceBody =
  SellerSupportCasesAddSellerCaseEvidenceBody.strict().refine(
    (body) => body.note !== undefined || (body.evidenceUrls?.length ?? 0) > 0,
    { message: "Cần ít nhất một trong note hoặc evidenceUrls" }
  )

type StoreParams = z.infer<typeof SellerSupportCasesListSellerCasesParams>
type CaseParams = z.infer<typeof SellerSupportCasesGetSellerCaseParams>
const casePipe = new ZodValidationPipe(SellerSupportCasesGetSellerCaseParams)

/** S-043, S-044: tranh chấp hoàn hàng của gian hàng thuộc người bán (R-05, R-24). */
@Controller("seller/stores/:storeId/cases")
@UseGuards(AccessTokenGuard)
export class SellerSupportController {
  constructor(private readonly support: SellerSupportService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(SellerSupportCasesListSellerCasesParams))
    params: StoreParams,
    @Query(new ZodValidationPipe(listQuery)) query: SellerCaseQuery
  ) {
    return this.support.list(sellerId(request), storeId(params.storeId), query)
  }

  @Get(":caseId")
  detail(@Req() request: AuthRequest, @Param(casePipe) params: CaseParams) {
    return this.support.detail(
      sellerId(request),
      storeId(params.storeId),
      params.caseId
    )
  }

  @Post(":caseId/evidence")
  addEvidence(
    @Req() request: AuthRequest,
    @Param(casePipe) params: CaseParams,
    @Body(new ZodValidationPipe(sellerEvidenceBody)) body: SellerEvidenceInput
  ) {
    return this.support.addEvidence(
      sellerId(request),
      storeId(params.storeId),
      params.caseId,
      body
    )
  }
}
