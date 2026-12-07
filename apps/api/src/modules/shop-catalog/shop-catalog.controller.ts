import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  CatalogSearchSearchProductsQueryParams,
  CatalogSearchSearchStoresQueryParams,
  CatalogSearchSuggestKeywordsQueryParams,
  PublicProductsByCodeGetProductDetailByCodeParams,
  PublicProductsGetProductDetailParams,
  PublicProductsGetVariantQuoteParams,
  PublicProductsGetVariantQuoteQueryParams,
  PublicProductsListProductsQueryParams,
  PublicProductsListRecommendationsQueryParams,
  PublicProductsRecordProductViewParams,
  PublicStoresByCodeGetPublicStoreByCodeParams,
  PublicStoresGetPublicStoreParams,
  PublicStoresListStoreProductsParams,
  PublicStoresListStoreProductsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as checkId } from "../../common/store-id.js"
import { OptionalAccessTokenGuard } from "./optional-access-token.guard.js"
import { PublicHomepageService } from "./public-homepage.service.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { PublicStoreService } from "./public-store.service.js"
import { RecommendationService } from "./recommendation.service.js"
import { ShopCatalogService } from "./shop-catalog.service.js"

/** Query là chuỗi: chỉ đổi chuỗi chữ số sang số, còn lại để schema được sinh từ chối. */
function integerQuery<T extends z.ZodType<number>>(schema: T) {
  return z.preprocess(
    (value) =>
      typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
    schema.refine((value) => Number.isInteger(value), "Phải là số nguyên")
  )
}

/** Như integerQuery nhưng cho tham số không bắt buộc, không có mặc định. */
function optionalIntegerQuery<T extends z.ZodType<number | undefined>>(
  schema: T
) {
  return z.preprocess(
    (value) =>
      typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
    schema.refine(
      (value) => value === undefined || Number.isInteger(value),
      "Phải là số nguyên"
    )
  )
}

const listQuery = PublicProductsListProductsQueryParams.strict().extend({
  limit: integerQuery(PublicProductsListProductsQueryParams.shape.limit),
  minRating: optionalIntegerQuery(
    PublicProductsListProductsQueryParams.shape.minRating
  ),
})
const searchQuery = CatalogSearchSearchProductsQueryParams.strict().extend({
  limit: integerQuery(CatalogSearchSearchProductsQueryParams.shape.limit),
  minRating: optionalIntegerQuery(
    CatalogSearchSearchProductsQueryParams.shape.minRating
  ),
})
// Schema được sinh cho searchStores đang thiếu cursor/limit dù OpenAPI có khai báo;
// dùng lại kiểu Cursor/PageSize được sinh của cùng hợp đồng cho tới khi sửa codegen.
const storeSearchQuery = CatalogSearchSearchStoresQueryParams.strict().extend({
  cursor: CatalogSearchSearchProductsQueryParams.shape.cursor,
  limit: integerQuery(CatalogSearchSearchProductsQueryParams.shape.limit),
})
const suggestQuery = CatalogSearchSuggestKeywordsQueryParams.strict().extend({
  limit: integerQuery(CatalogSearchSuggestKeywordsQueryParams.shape.limit),
})
const recommendationQuery =
  PublicProductsListRecommendationsQueryParams.strict().extend({
    limit: integerQuery(
      PublicProductsListRecommendationsQueryParams.shape.limit
    ),
  })
const viewParams = PublicProductsRecordProductViewParams.strict()

/** Chỉ người mua đăng nhập có lịch sử cá nhân; khách và vai trò khác coi như ẩn danh. */
function buyerOf(request: Partial<AuthRequest>) {
  return request.user?.role === "NguoiMua" ? BigInt(request.user.id) : undefined
}

const quoteQuery = PublicProductsGetVariantQuoteQueryParams.strict().extend({
  quantity: integerQuery(
    PublicProductsGetVariantQuoteQueryParams.shape.quantity
  ),
})
const storeProductsQuery =
  PublicStoresListStoreProductsQueryParams.strict().extend({
    limit: integerQuery(PublicStoresListStoreProductsQueryParams.shape.limit),
  })

/** Kiểm tra ID trong miền bigint ngoài regex của hợp đồng. */
function ids<T extends Record<string, string | undefined>>(value: T) {
  for (const item of Object.values(value)) if (item) checkId(item)
  return value
}

@Controller("homepage")
export class ShopHomepageController {
  constructor(private readonly service: PublicHomepageService) {}

  @Get()
  homepage() {
    return this.service.homepage()
  }
}

@Controller("categories")
export class PublicCategoriesController {
  constructor(private readonly service: PublicHomepageService) {}

  @Get()
  categories() {
    return this.service.categories()
  }
}

@Controller("products")
export class PublicProductsController {
  constructor(
    private readonly service: ShopCatalogService,
    private readonly recommender: RecommendationService
  ) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listQuery)) query: z.infer<typeof listQuery>
  ) {
    ids({ categoryId: query.categoryId })
    return this.service.listProducts({ ...query, sort: query.sort ?? "newest" })
  }

  // Khai báo trước /:productId để "recommendations" không bị hiểu là ID.
  @Get("recommendations")
  @UseGuards(OptionalAccessTokenGuard)
  async recommendations(
    @Query(new ZodValidationPipe(recommendationQuery))
    query: z.infer<typeof recommendationQuery>,
    @Req() request: Partial<AuthRequest>
  ) {
    ids({ productId: query.productId })
    const recent = query.recentProductIds?.split(",") ?? []
    recent.forEach((id) => ids({ recentProductIds: id }))
    const ranked = await this.recommender.recommend({
      productId:
        query.productId === undefined ? undefined : BigInt(query.productId),
      recentProductIds: recent.map(BigInt),
      buyerId: buyerOf(request),
      limit: query.limit,
    })
    return { items: await this.service.cards(ranked) }
  }

  @Post(":productId/views")
  @HttpCode(204)
  @UseGuards(OptionalAccessTokenGuard)
  async recordView(
    @Param(new ZodValidationPipe(viewParams))
    params: z.infer<typeof viewParams>,
    @Req() request: Partial<AuthRequest>
  ) {
    ids({ productId: params.productId })
    await this.recommender.recordView(
      BigInt(params.productId),
      buyerOf(request)
    )
  }

  @Get(":productId")
  detail(
    @Param(new ZodValidationPipe(PublicProductsGetProductDetailParams))
    params: z.infer<typeof PublicProductsGetProductDetailParams>
  ) {
    return this.service.productDetail(ids(params).productId)
  }

  @Get(":productId/variants/:variantId")
  quote(
    @Param(new ZodValidationPipe(PublicProductsGetVariantQuoteParams))
    params: z.infer<typeof PublicProductsGetVariantQuoteParams>,
    @Query(new ZodValidationPipe(quoteQuery)) query: z.infer<typeof quoteQuery>
  ) {
    const { productId, variantId } = ids(params)
    return this.service.variantQuote(productId, variantId, query.quantity)
  }
}

// Route hai đoạn by-code/:code không trùng /:productId (một đoạn) hay
// /:productId/variants/:variantId (ba đoạn).
@Controller("products/by-code")
export class PublicProductsByCodeController {
  constructor(private readonly service: ShopCatalogService) {}

  @Get(":code")
  detail(
    @Param(
      new ZodValidationPipe(PublicProductsByCodeGetProductDetailByCodeParams)
    )
    params: z.infer<typeof PublicProductsByCodeGetProductDetailByCodeParams>
  ) {
    return this.service.productDetailByCode(params.code)
  }
}

@Controller("search")
export class CatalogSearchController {
  constructor(
    private readonly catalog: ShopCatalogService,
    private readonly stores: PublicStoreService
  ) {}

  @Get()
  products(
    @Query(new ZodValidationPipe(searchQuery))
    query: z.infer<typeof searchQuery>
  ) {
    ids({ categoryId: query.categoryId })
    return this.catalog.listProducts({
      ...query,
      sort: query.sort ?? "relevance",
    })
  }

  @Get("stores")
  searchStores(
    @Query(new ZodValidationPipe(storeSearchQuery))
    query: z.infer<typeof storeSearchQuery>
  ) {
    return this.stores.search(query)
  }

  @Get("suggestions")
  suggestions(
    @Query(new ZodValidationPipe(suggestQuery))
    query: z.infer<typeof suggestQuery>
  ) {
    return this.catalog.suggestions(query.q, query.limit)
  }
}

// stores/by-code/:code là hai đoạn sau stores nên không trùng stores/:storeId;
// stores/:storeId/products chỉ khớp đoạn cuối "products".
@Controller("stores/by-code")
export class PublicStoresByCodeController {
  constructor(private readonly service: PublicStoreService) {}

  @Get(":code")
  store(
    @Param(new ZodValidationPipe(PublicStoresByCodeGetPublicStoreByCodeParams))
    params: z.infer<typeof PublicStoresByCodeGetPublicStoreByCodeParams>
  ) {
    return this.service.storeByCode(params.code)
  }
}

@Controller("stores/:storeId")
export class PublicStoresController {
  constructor(private readonly service: PublicStoreService) {}

  @Get()
  store(
    @Param(new ZodValidationPipe(PublicStoresGetPublicStoreParams))
    params: z.infer<typeof PublicStoresGetPublicStoreParams>
  ) {
    return this.service.store(ids(params).storeId)
  }

  @Get("products")
  products(
    @Param(new ZodValidationPipe(PublicStoresListStoreProductsParams))
    params: z.infer<typeof PublicStoresListStoreProductsParams>,
    @Query(new ZodValidationPipe(storeProductsQuery))
    query: z.infer<typeof storeProductsQuery>
  ) {
    const { shopCategoryId, ...filters } = query
    ids({ shopCategoryId })
    return this.service.products(ids(params).storeId, shopCategoryId, {
      ...filters,
      sort: filters.sort ?? "newest",
    })
  }
}
