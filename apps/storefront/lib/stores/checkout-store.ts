import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

import {
  normalizeCheckoutSource,
  type CheckoutSource,
} from "@/components/commerce/checkout-helpers"

// Nguồn báo giá của trang đặt hàng (dòng giỏ đã chọn hoặc mua ngay) giữ trong
// sessionStorage thay vì query string để URL không lộ id nội bộ. Chỉ sống
// trong tab hiện tại, tải lại trang vẫn giữ; xóa sau khi đặt đơn thành công.

interface CheckoutState {
  source: CheckoutSource | null
  /** Đã đọc lại sessionStorage ở client (server luôn là false). */
  hydrated: boolean
  setSource: (source: CheckoutSource) => void
  clearSource: () => void
}

export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set) => ({
      source: null,
      hydrated: false,
      setSource: (source) => set({ source }),
      clearSource: () => set({ source: null }),
    }),
    {
      name: "checkout-source",
      storage: createJSONStorage(() => sessionStorage),
      // Đọc lại thủ công sau khi mount để tránh lệch HTML server/client.
      skipHydration: true,
      partialize: (state) => ({ source: state.source }),
      // Dữ liệu lưu có thể cũ/sửa tay: kiểm tra lại; chưa lưu thì giữ nguyên.
      merge: (persisted, current) =>
        persisted && typeof persisted === "object" && "source" in persisted
          ? { ...current, source: normalizeCheckoutSource(persisted.source) }
          : current,
    }
  )
)

/**
 * Đọc lại nguồn báo giá từ sessionStorage rồi đánh dấu đã sẵn sàng; vẫn đánh
 * dấu khi trình duyệt chặn storage để trang không kẹt ở trạng thái tải.
 */
export async function hydrateCheckoutStore() {
  try {
    await useCheckoutStore.persist.rehydrate()
  } catch {
    // Storage bị chặn hoặc hỏng: dùng trạng thái đang có trong bộ nhớ.
  }
  useCheckoutStore.setState({ hydrated: true })
}
