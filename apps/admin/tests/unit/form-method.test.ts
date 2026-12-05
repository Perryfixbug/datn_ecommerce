import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

import { describe, expect, it } from "vitest"

const appRoot = join(import.meta.dirname, "../..")

// Form nào cũng xử lý bằng JS; nếu người dùng bấm gửi trước khi trang hydrate
// (mạng chậm, JS lỗi) trình duyệt sẽ tự submit GET và đưa mật khẩu/email lên URL.
// Bắt buộc method="post" cho mọi form, trừ ô tìm kiếm (role="search").
function formsWithoutPost() {
  const missing: string[] = []
  let scanned = 0
  for (const dir of ["app", "components"]) {
    const files = readdirSync(join(appRoot, dir), {
      recursive: true,
      encoding: "utf8",
    }).filter((file) => file.endsWith(".tsx"))
    for (const file of files) {
      const source = readFileSync(join(appRoot, dir, file), "utf8")
      for (const match of source.matchAll(/<form\b[^>]*>/g)) {
        const tag = match[0]
        scanned += 1
        if (tag.includes('role="search"') || tag.includes('method="post"'))
          continue
        missing.push(relative(appRoot, join(appRoot, dir, file)))
      }
    }
  }
  return { missing, scanned }
}

describe("form không để lộ dữ liệu lên URL", () => {
  it('mọi form (trừ tìm kiếm) khai báo method="post"', () => {
    const { missing, scanned } = formsWithoutPost()
    expect(scanned).toBeGreaterThan(0)
    expect(missing).toEqual([])
  })
})
