import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  FilterPanelSkeleton,
  ProductGridSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/**
 * Tìm kiếm/duyệt sản phẩm: đầu trang, tiêu đề + tổng số kết quả, cột bộ lọc
 * 260px (danh mục, tỉnh/thành, khoảng giá, tình trạng, sắp xếp) và lưới sản
 * phẩm bên phải.
 */
export default async function SearchLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")} header>
      <div className="anha-shop-width py-8">
        <Bone className="h-10 w-72 max-w-full" />
        <Bone className="mt-2 h-4 w-32" />
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <FilterPanelSkeleton fields={4} options={3} />
          <ProductGridSkeleton count={8} />
        </div>
      </div>
    </ShopSkeleton>
  )
}
