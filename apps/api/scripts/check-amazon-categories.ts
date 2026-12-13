// Kiểm tra danh mục sàn mà importer sẽ gán cho tập ASIN đã lấy mẫu, không ghi
// database. Đầu vào là file JSON `{ "<asin>": ["Home & Kitchen", ...] }` (job
// lấy mẫu sinh categories.json). Thứ tự giống importer: danh mục theo ASIN
// (amazon-category-by-asin.json), rồi category map, cuối cùng là dự phòng.
// Chạy: pnpm --filter api exec tsx scripts/check-amazon-categories.ts <file>
import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  categorySegments,
  parseCategoryOverrides,
  resolveCategoryPath,
} from "./amazon-import-values.js"

const input = process.argv[2]
if (!input) throw new Error("Cần đường dẫn file categories.json")

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"))
}

const categories = readJson(input) as Record<string, unknown>
const categoryMap = readJson(
  fileURLToPath(new URL("amazon-category-map.json", import.meta.url))
) as Record<string, string[]>
const overridePath = fileURLToPath(
  new URL("amazon-category-by-asin.json", import.meta.url)
)
const overrides = existsSync(overridePath)
  ? parseCategoryOverrides(readJson(overridePath))
  : new Map<string, string[]>()

// Dự phòng của resolveCategoryPath: "Khác > ..." hoặc một cấp.
function isFallback(path: string[]) {
  return path.length !== 2 || path[0] === "Khác"
}

const counts = new Map<string, number>()
const fallbacks = new Map<string, number>()
let overridden = 0
for (const [asin, category] of Object.entries(categories)) {
  const override = overrides.get(asin)
  if (override) overridden++
  const path =
    override ?? resolveCategoryPath(categorySegments({ category }), categoryMap)
  const name = path.join(" > ")
  counts.set(name, (counts.get(name) ?? 0) + 1)
  if (isFallback(path)) {
    const source = categorySegments({ category }).join(" > ")
    fallbacks.set(source, (fallbacks.get(source) ?? 0) + 1)
  }
}

const groups = new Map<string, number>()
for (const [name, count] of counts) {
  const group = name.split(" > ")[0]!
  groups.set(group, (groups.get(group) ?? 0) + count)
}
const total = Object.keys(categories).length
console.log(`Tổng ASIN: ${total} (theo amazon-category-by-asin: ${overridden})`)
for (const [group, groupCount] of [...groups].sort((a, b) => b[1] - a[1])) {
  console.log(`\n${group}: ${groupCount}`)
  for (const [name, count] of [...counts]
    .filter(([path]) => path.split(" > ")[0] === group)
    .sort((a, b) => b[1] - a[1]))
    console.log(`  ${String(count).padStart(5)}  ${name}`)
}
const fallbackCount = [...fallbacks.values()].reduce((a, b) => a + b, 0)
console.log(`\nSố sản phẩm rơi vào danh mục dự phòng: ${fallbackCount}`)
for (const [source, count] of fallbacks) console.log(`  ${count}  ${source}`)
if (fallbackCount) process.exitCode = 1
