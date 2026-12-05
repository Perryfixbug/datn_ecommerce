import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ThemeProvider } from "@/components/theme-provider"

const setTheme = vi.fn()

vi.mock("next-themes", () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => ({ resolvedTheme: "light", setTheme }),
}))

describe("ThemeProvider phím tắt", () => {
  afterEach(() => setTheme.mockClear())

  it("bỏ qua keydown không có key (tự điền của trình duyệt) mà không lỗi", () => {
    const errors: unknown[] = []
    const onError = (event: ErrorEvent) => errors.push(event.error)
    window.addEventListener("error", onError)
    render(<ThemeProvider>nội dung</ThemeProvider>)

    window.dispatchEvent(new Event("keydown"))

    window.removeEventListener("error", onError)
    expect(errors).toEqual([])
    expect(setTheme).not.toHaveBeenCalled()
  })

  it("phím d đổi theme", () => {
    render(<ThemeProvider>nội dung</ThemeProvider>)

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "D" }))

    expect(setTheme).toHaveBeenCalledWith("dark")
  })
})
