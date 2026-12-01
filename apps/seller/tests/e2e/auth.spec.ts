import { expect, test } from "@playwright/test"

test.describe("cổng đăng nhập kênh người bán", () => {
  test("chưa đăng nhập vào tổng quan thì chuyển về /login", async ({
    page,
  }) => {
    await page.goto("/")
    await expect(page).toHaveURL(/\/login(\?.*)?$/)
    // Không phụ thuộc ngôn ngữ: ô email có nhãn "Email" ở cả hai locale.
    await expect(page.getByLabel("Email")).toBeVisible()
  })

  test("trang con giữ đích quay lại trong ?next=", async ({ page }) => {
    await page.goto("/orders?status=ChoXacNhan")
    await expect(page).toHaveURL(/\/login\?next=/)
    expect(new URL(page.url()).searchParams.get("next")).toBe(
      "/orders?status=ChoXacNhan"
    )
  })

  test("form đăng nhập báo lỗi khi gửi trống", async ({ page }) => {
    await page.goto("/login")
    await page.locator('button[type="submit"]').click()
    await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible()
  })
})
