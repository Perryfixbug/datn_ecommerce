import { cookies } from "next/headers"

import {
  SELECTED_STORE_COOKIE,
  parseSelectedStoreId,
} from "./selected-store-cookie"

/** Cửa hàng đang chọn theo cookie phiên, dùng ở Server Component. */
export async function getSelectedStoreId() {
  const store = await cookies()
  return parseSelectedStoreId(store.get(SELECTED_STORE_COOKIE)?.value)
}
