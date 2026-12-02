import { useSyncExternalStore } from "react"

const subscribe = () => () => {}

/**
 * `false` khi render phía server và trong lúc hydrate, `true` sau đó. Dùng để
 * khối dữ liệu client luôn hydrate bằng đúng skeleton server đã vẽ: trang có
 * `loading.tsx` được stream nên lúc phần thân hydrate, cache React Query có thể
 * đã có dữ liệu (layout tải trước), gây lệch HTML nếu render dữ liệu ngay.
 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}
