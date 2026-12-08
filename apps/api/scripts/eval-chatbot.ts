// Đánh giá truy xuất của chatbot C-054 trên bộ câu hỏi chatbot-eval-set.ts:
// so ba cách xếp hạng (vector, từ khóa BM25, lai RRF) và với câu nối tiếp thì so
// câu gốc, ghép câu trước và viết lại bằng model. Chỉ đo bước truy xuất, không
// sinh câu trả lời. Cần DATABASE_URL và đã chạy `pnpm index:chatbot`; `--rewrite`
// cần thêm GEMINI_API_KEY.
//
//   pnpm eval:chatbot                 # không gọi model viết lại
//   pnpm eval:chatbot --rewrite       # thêm chiến lược viết lại (mỗi câu nối tiếp 1 lượt gọi)
//   pnpm eval:chatbot --out kq.json   # lưu kết quả chi tiết
import { writeFileSync } from "node:fs"
import { normalizeText } from "../src/modules/shop-catalog/catalog-rules.js"
import {
  CHAT_MODEL,
  queryInput,
  type KnowledgeKind,
} from "../src/modules/chatbot/chatbot-knowledge.js"
import {
  REWRITE_PROMPT,
  buildKeywordIndex,
  cleanRewrite,
  fallbackQuery,
  rank,
  rewriteInput,
  type Match,
  type RetrievalEntry,
  type RetrievalMode,
} from "../src/modules/chatbot/chatbot-retrieval.js"
import { EVAL_SET, type EvalCase } from "./chatbot-eval-set.js"
import { chatbotScriptEnv, sleep, withRetry } from "./chatbot-script-env.js"

const LIMITS: Record<KnowledgeKind, number> = { SanPham: 8, ChinhSach: 3 }
const MODES: RetrievalMode[] = ["vector", "keyword", "hybrid"]
type Strategy = "raw" | "heuristic" | "rewrite"

const args = process.argv.slice(2)
const useRewrite = args.includes("--rewrite")
const outIndex = args.indexOf("--out")
const outPath = outIndex >= 0 ? args[outIndex + 1] : undefined

const { db, gemini, embed } = chatbotScriptEnv()

/** Tên và dòng danh mục (bỏ dấu) của một đoạn sản phẩm để chấm đúng/sai. */
function productLabel(entry: Pick<RetrievalEntry, "text">) {
  const [title = "", second = ""] = entry.text.split("\n")
  return normalizeText(
    `${title} ${second.startsWith("Danh mục:") ? second : ""}`
  )
}

function relevant(item: EvalCase, match: Match) {
  if ("policy" in item.expect) return item.expect.policy.includes(match.key)
  const label = productLabel(match)
  return item.expect.product.some((phrase) => label.includes(phrase))
}

async function rewrite(item: EvalCase) {
  const response = await withRetry(() =>
    gemini().models.generateContent({
      model: CHAT_MODEL,
      contents: [
        {
          role: "user",
          parts: [{ text: rewriteInput(item.history ?? [], item.question) }],
        },
      ],
      config: {
        systemInstruction: REWRITE_PROMPT,
        temperature: 0,
        maxOutputTokens: 120,
      },
    })
  )
  // Giữ dưới giới hạn số lượt gọi mỗi phút của gói miễn phí.
  await sleep(4_000)
  return cleanRewrite(response.text ?? "", item.question)
}

type Score = { hit1: number; hit3: number; hitAll: number; rr: number }

function score(item: EvalCase, matches: Match[]): Score {
  const kind: KnowledgeKind = "policy" in item.expect ? "ChinhSach" : "SanPham"
  const list = matches.filter((match) => match.kind === kind)
  const position = list.findIndex((match) => relevant(item, match))
  return {
    hit1: position === 0 ? 1 : 0,
    hit3: position >= 0 && position < 3 ? 1 : 0,
    hitAll: position >= 0 ? 1 : 0,
    rr: position >= 0 ? 1 / (position + 1) : 0,
  }
}

const percent = (value: number) => `${(value * 100).toFixed(1)}%`

async function main() {
  const rows = await db.kienThucChatbot.findMany({
    select: {
      khoa: true,
      loai: true,
      idSanPham: true,
      noiDung: true,
      vector: true,
    },
  })
  if (!rows.length)
    throw new Error(
      "Bảng KienThucChatbot trống: chạy `pnpm index:chatbot` trước"
    )
  const entries: RetrievalEntry[] = rows.map((row) => ({
    key: row.khoa,
    kind: row.loai as KnowledgeKind,
    productId: row.idSanPham,
    text: row.noiDung,
    vector: Float32Array.from(row.vector),
  }))
  const keywords = buildKeywordIndex(entries.map((entry) => entry.text))
  const products = entries.filter((entry) => entry.kind === "SanPham")
  const policies = new Set(
    entries.filter((e) => e.kind === "ChinhSach").map((e) => e.key)
  )

  // Câu không có đáp án trong dữ liệu hiện tại thì không chấm.
  const skipped: string[] = []
  const cases = EVAL_SET.filter((item) => {
    const answerable =
      "policy" in item.expect
        ? item.expect.policy.some((key) => policies.has(key))
        : products.some((entry) =>
            (item.expect as { product: string[] }).product.some((phrase) =>
              productLabel(entry).includes(phrase)
            )
          )
    if (!answerable) skipped.push(item.id)
    return answerable
  })

  const strategies: Strategy[] = useRewrite
    ? ["raw", "heuristic", "rewrite"]
    : ["raw", "heuristic"]
  const queries = new Map<string, Record<Strategy, string>>()
  for (const item of cases) {
    const history = item.history ?? []
    queries.set(item.id, {
      raw: item.question,
      heuristic: fallbackQuery(history, item.question),
      rewrite:
        useRewrite && history.length ? await rewrite(item) : item.question,
    })
  }

  const texts = [
    ...new Set([...queries.values()].flatMap((query) => Object.values(query))),
  ]
  const vectors = new Map<string, number[]>()
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50)
    const result = await embed(batch.map(queryInput))
    batch.forEach((text, j) => vectors.set(text, result[j]!))
  }

  const groupOf = (item: EvalCase) =>
    item.history?.length
      ? "Câu nối tiếp"
      : "policy" in item.expect
        ? "Quy định"
        : "Sản phẩm"
  const details: Record<string, unknown>[] = []
  const totals = new Map<string, Score & { n: number }>()
  for (const item of cases) {
    const query = queries.get(item.id)!
    for (const strategy of strategies) {
      // Câu không có lịch sử thì mọi chiến lược như nhau: chỉ chấm một lần.
      if (!item.history?.length && strategy !== "raw") continue
      const text = query[strategy]
      for (const mode of MODES) {
        const matches = rank(
          entries,
          keywords,
          { vector: vectors.get(text)!, text },
          LIMITS,
          mode
        )
        const result = score(item, matches)
        const label = item.history?.length ? `${mode} / ${strategy}` : mode
        const key = `${groupOf(item)}|${label}`
        const total = totals.get(key) ?? {
          n: 0,
          hit1: 0,
          hit3: 0,
          hitAll: 0,
          rr: 0,
        }
        totals.set(key, {
          n: total.n + 1,
          hit1: total.hit1 + result.hit1,
          hit3: total.hit3 + result.hit3,
          hitAll: total.hitAll + result.hitAll,
          rr: total.rr + result.rr,
        })
        details.push({
          id: item.id,
          strategy,
          mode,
          query: text,
          ...result,
          top: matches
            .filter((match) =>
              "policy" in item.expect
                ? match.kind === "ChinhSach"
                : match.kind === "SanPham"
            )
            .slice(0, 3)
            .map((match) => match.text.split("\n")[0]),
        })
      }
    }
  }

  console.log(
    `Tri thức: ${products.length} sản phẩm, ${policies.size} quy định. Chấm ${cases.length}/${EVAL_SET.length} câu` +
      (skipped.length
        ? ` (bỏ qua vì không có dữ liệu: ${skipped.join(", ")})`
        : "") +
      "."
  )
  console.log(
    "Top-k: sản phẩm 8, quy định 3. Hit@k = tỷ lệ câu có đáp án đúng trong k kết quả đầu; MRR = trung bình 1/hạng của đáp án đúng đầu tiên.\n"
  )
  console.log(
    "| Nhóm | Cách truy xuất | Số câu | Hit@1 | Hit@3 | Hit@k | MRR |"
  )
  console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: |")
  for (const [key, total] of [...totals.entries()].sort()) {
    const [group, label] = key.split("|")
    console.log(
      `| ${group} | ${label} | ${total.n} | ${percent(total.hit1 / total.n)} | ${percent(total.hit3 / total.n)} | ${percent(total.hitAll / total.n)} | ${(total.rr / total.n).toFixed(3)} |`
    )
  }
  if (outPath) {
    writeFileSync(
      outPath,
      JSON.stringify({ skipped, details, queries: [...queries] }, null, 2)
    )
    console.log(`\nĐã lưu chi tiết vào ${outPath}`)
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
