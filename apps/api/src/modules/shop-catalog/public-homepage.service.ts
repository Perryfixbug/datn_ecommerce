import { Injectable } from "@nestjs/common"
import type { z } from "zod"
import { HomepageGetHomepageResponse } from "../../../../../packages/api-contract/src/generated/admin.js"
import type {
  PublicCategoriesListPublicCategoriesResponse,
  ShopHomepageGetPublicHomepageResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"

type PublicHomepage = z.infer<typeof ShopHomepageGetPublicHomepageResponse>
const publishedSchema = HomepageGetHomepageResponse.shape.draft

@Injectable()
export class PublicHomepageService {
  constructor(private readonly db: PrismaService) {}

  /**
   * C-012: đọc bản đã xuất bản của cấu hình Admin (HomepageConfig id 1). Chỉ trả
   * phần tử đang bật và trong khung thời gian tại `now`; bỏ danh mục đã xóa và mục
   * danh mục không còn danh mục nào. Không lộ bản nháp hay version quản trị.
   */
  async homepage(now = new Date()): Promise<PublicHomepage> {
    const row = await this.db.homepageConfig.findUnique({
      where: { id: 1 },
      select: { published: true, publishedVersion: true, publishedAt: true },
    })
    if (!row?.published || row.publishedVersion === null)
      return { publishedVersion: null, publishedAt: null, items: [] }
    const published = publishedSchema.parse(row.published)
    const time = now.getTime()
    const active = published.items.filter(
      (item) =>
        item.enabled &&
        (!item.startsAt || Date.parse(item.startsAt) <= time) &&
        (!item.endsAt || time < Date.parse(item.endsAt))
    )
    const ids = [
      ...new Set(active.flatMap((item) => item.categoryIds).map(BigInt)),
    ]
    const categories = ids.length
      ? await this.db.danhMuc.findMany({
          where: { idDanhMuc: { in: ids } },
          select: { idDanhMuc: true, tenDanhMuc: true },
        })
      : []
    const names = new Map(
      categories.map((row) => [row.idDanhMuc.toString(), row.tenDanhMuc])
    )
    return {
      publishedVersion: row.publishedVersion,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      items: active.flatMap((item) => {
        const refs = item.categoryIds.flatMap((categoryId) => {
          const name = names.get(categoryId)
          return name === undefined ? [] : [{ categoryId, name }]
        })
        if (item.kind === "category-section" && !refs.length) return []
        return [
          {
            itemId: item.itemId,
            kind: item.kind,
            title: item.title,
            imageUrl: item.imageUrl,
            targetUrl: item.targetUrl,
            categories: item.kind === "category-section" ? refs : [],
          },
        ]
      }),
    }
  }

  /** Danh mục sàn công khai dạng phẳng (nguồn A-017). */
  async categories(): Promise<
    z.infer<typeof PublicCategoriesListPublicCategoriesResponse>
  > {
    const rows = await this.db.danhMuc.findMany({
      select: { idDanhMuc: true, idDanhMucCha: true, tenDanhMuc: true },
      orderBy: [
        { idDanhMucCha: { sort: "asc", nulls: "first" } },
        { idDanhMuc: "asc" },
      ],
    })
    return {
      items: rows.map((row) => ({
        categoryId: row.idDanhMuc.toString(),
        parentId: row.idDanhMucCha?.toString() ?? null,
        name: row.tenDanhMuc,
      })),
    }
  }
}
