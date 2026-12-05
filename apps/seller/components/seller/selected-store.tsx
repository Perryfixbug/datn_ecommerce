"use client"

import { useSellerStoresList } from "@shared/api-client/shop"
import { useSearchParams } from "next/navigation"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { usePathname, useRouter } from "@/i18n/navigation"
import {
  readSelectedStoreCookie,
  selectedStoreCookieString,
} from "@/lib/selected-store-cookie"

import { switchStorePath } from "./seller-helpers"

/** Tham số phân trang bỏ đi khi đổi cửa hàng (con trỏ thuộc cửa hàng cũ). */
const RESET_PARAMS = new Set(["cursor", "page"])

type SelectedStoreContextValue = {
  storeId: string | undefined
  selectStore: (storeId: string) => void
}

const SelectedStoreContext = createContext<SelectedStoreContextValue>({
  storeId: undefined,
  selectStore: () => undefined,
})

// Cookie là nguồn dữ liệu ngoài React: ghi cookie thì báo cho các component
// đang đọc để render lại.
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function readCookie() {
  return readSelectedStoreCookie(document.cookie)
}

/** Ghi cookie phiên cửa hàng đang chọn; `undefined` xóa cookie. */
function writeSelectedStoreCookie(storeId: string | undefined) {
  document.cookie = selectedStoreCookieString(storeId)
  listeners.forEach((listener) => listener())
}

/**
 * Giữ cửa hàng đang quản lý cho toàn kênh người bán bằng cookie phiên thay
 * cho `?store=`. Lúc render phía server và hydrate dùng giá trị layout đọc từ
 * cookie; sau đó đọc trực tiếp `document.cookie` ở mỗi lần render (provider
 * render lại khi điều hướng, nên thấy cả cookie proxy vừa ghi cho liên kết
 * thông báo cũ còn `?store=`). Chưa chọn hoặc cửa hàng không còn thuộc tài
 * khoản thì tự chọn cửa hàng đầu tiên.
 */
export function SelectedStoreProvider({
  initialStoreId,
  children,
}: {
  initialStoreId: string | undefined
  children: ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const storeId = useSyncExternalStore(
    subscribe,
    readCookie,
    () => initialStoreId
  )
  const items = useSellerStoresList().data?.items

  const selectStore = useCallback(
    (next: string) => {
      writeSelectedStoreCookie(next)
      const listPath = switchStorePath(pathname)
      if (listPath !== pathname) {
        // Trang chi tiết thuộc cửa hàng cũ: về trang danh sách của khu vực.
        router.push(listPath)
      } else {
        const query: Record<string, string> = {}
        params.forEach((value, key) => {
          if (!RESET_PARAMS.has(key)) query[key] = value
        })
        router.replace({ pathname, query })
      }
      router.refresh()
    },
    [params, pathname, router]
  )

  useEffect(() => {
    if (!items?.length) return
    if (storeId && items.some((item) => item.storeId === storeId)) return
    writeSelectedStoreCookie(items[0]!.storeId)
    router.refresh()
  }, [items, router, storeId])

  const value = useMemo(
    () => ({ storeId, selectStore }),
    [storeId, selectStore]
  )
  return (
    <SelectedStoreContext.Provider value={value}>
      {children}
    </SelectedStoreContext.Provider>
  )
}

/** ID cửa hàng đang chọn (có thể chưa có khi danh sách cửa hàng chưa tải). */
export function useSelectedStoreId() {
  return useContext(SelectedStoreContext).storeId
}

/** Đổi cửa hàng đang quản lý: ghi cookie phiên và tải lại trang theo cửa hàng mới. */
export function useSelectStore() {
  return useContext(SelectedStoreContext).selectStore
}
