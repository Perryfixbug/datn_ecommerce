import type { PrismaClient } from "../../../generated/prisma/client.js"
import { publicProductWhere } from "../shop-catalog/catalog-rules.js"
import {
  chunkHash,
  documentInput,
  productChunk,
  type KnowledgeChunk,
} from "./chatbot-knowledge.js"
import { policyChunks } from "./chatbot-policies.js"

export type Embed = (texts: string[]) => Promise<number[][]>

export type IndexResult = {
  total: number
  embedded: number
  unchanged: number
  removed: number
}

/** Mỗi lần gọi embedding tối đa 50 đoạn để vừa giới hạn gói miễn phí. */
const EMBED_BATCH = 50

/** Đoạn tri thức của mọi sản phẩm đang công khai (R-17) và chính sách sàn. */
async function collectChunks(db: PrismaClient) {
  const [products, categories] = await Promise.all([
    db.sanPham.findMany({
      where: publicProductWhere,
      select: {
        idSanPham: true,
        idDanhMuc: true,
        tenSanPham: true,
        moTa: true,
        phanLoai: true,
        details: true,
        cuaHang: { select: { tenShop: true, tinh: true } },
        danhSachBienThe: {
          where: { deletedAt: null },
          select: { tenBienThe: true },
          take: 12,
        },
      },
      orderBy: { idSanPham: "asc" },
    }),
    db.danhMuc.findMany({
      select: { idDanhMuc: true, idDanhMucCha: true, tenDanhMuc: true },
    }),
  ])
  const byId = new Map(categories.map((row) => [row.idDanhMuc, row]))
  const path = (id: bigint) => {
    const names: string[] = []
    const seen = new Set<bigint>()
    for (
      let node = byId.get(id);
      node && !seen.has(node.idDanhMuc);
      node = node.idDanhMucCha == null ? undefined : byId.get(node.idDanhMucCha)
    ) {
      seen.add(node.idDanhMuc)
      names.unshift(node.tenDanhMuc)
    }
    return names
  }
  const chunks: KnowledgeChunk[] = products.map((row) =>
    productChunk({
      idSanPham: row.idSanPham,
      tenSanPham: row.tenSanPham,
      moTa: row.moTa,
      phanLoai: row.phanLoai,
      details: row.details,
      categoryPath: path(row.idDanhMuc),
      storeName: row.cuaHang.tenShop,
      province: row.cuaHang.tinh,
      variants: row.danhSachBienThe.map((variant) => variant.tenBienThe),
    })
  )
  return [...policyChunks(), ...chunks]
}

/**
 * Đồng bộ bảng KienThucChatbot: chỉ gọi embedding cho đoạn mới hoặc đã đổi nội
 * dung (so bằng mã băm), xóa đoạn của sản phẩm không còn công khai.
 */
export async function syncKnowledge(
  db: PrismaClient,
  embed: Embed,
  options: { pauseMs?: number; log?: (line: string) => void } = {}
): Promise<IndexResult> {
  const chunks = await collectChunks(db)
  const existing = await db.kienThucChatbot.findMany({
    select: { khoa: true, bam: true },
  })
  const stored = new Map(existing.map((row) => [row.khoa, row.bam]))
  const pending = chunks
    .map((chunk) => ({ chunk, hash: chunkHash(chunk) }))
    .filter(({ chunk, hash }) => stored.get(chunk.key) !== hash)

  for (let start = 0; start < pending.length; start += EMBED_BATCH) {
    if (start > 0 && options.pauseMs)
      await new Promise((resolve) => setTimeout(resolve, options.pauseMs))
    const batch = pending.slice(start, start + EMBED_BATCH)
    const vectors = await embed(batch.map(({ chunk }) => documentInput(chunk)))
    const now = new Date()
    await db.$transaction(
      batch.map(({ chunk, hash }, index) => {
        const data = {
          loai: chunk.kind,
          idSanPham: chunk.productId,
          noiDung: chunk.title + "\n" + chunk.text,
          bam: hash,
          vector: vectors[index]!,
          updatedAt: now,
        }
        return db.kienThucChatbot.upsert({
          where: { khoa: chunk.key },
          create: { khoa: chunk.key, ...data },
          update: data,
        })
      })
    )
    options.log?.(
      `Đã embedding ${Math.min(start + EMBED_BATCH, pending.length)}/${pending.length}`
    )
  }

  const keys = new Set(chunks.map((chunk) => chunk.key))
  const stale = existing.map((row) => row.khoa).filter((key) => !keys.has(key))
  if (stale.length)
    await db.kienThucChatbot.deleteMany({ where: { khoa: { in: stale } } })

  return {
    total: chunks.length,
    embedded: pending.length,
    unchanged: chunks.length - pending.length,
    removed: stale.length,
  }
}
