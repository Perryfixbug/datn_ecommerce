import { Injectable } from "@nestjs/common"
import {
  isPublicProduct,
  lineTotal,
  publicProductWhere,
  unitPriceFor,
  wholesaleTiers,
  type VisibilityRow,
} from "./catalog-rules.js"

/**
 * Public provider cho module khác (giỏ hàng, checkout): điều kiện công khai R-17/R-23
 * và đơn giá sau bậc giá sỉ, để mọi nơi dùng chung một quy tắc.
 */
@Injectable()
export class PublicCatalogPolicy {
  readonly productWhere = publicProductWhere

  isPublicProduct(row: VisibilityRow) {
    return isPublicProduct(row)
  }

  /** Đơn giá áp bậc giá sỉ khớp quantity; tiers là JSON wholesaleTiers của biến thể. */
  quote(retailPrice: string, tiers: unknown, quantity: number) {
    const unitPrice = unitPriceFor(retailPrice, wholesaleTiers(tiers), quantity)
    return { unitPrice, lineTotal: lineTotal(unitPrice, quantity) }
  }
}
