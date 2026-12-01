import { getTranslations } from "next-intl/server"

/** Nhãn "Đang tải dữ liệu…" đã dịch cho vùng khung chờ của các route quản trị. */
export async function getAdminLoadingLabel() {
  const t = await getTranslations("adminShell.states")
  return t("loading")
}
