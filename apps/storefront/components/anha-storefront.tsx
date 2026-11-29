import Image from "next/image"
import type { ReactNode } from "react"
import { Link } from "@/i18n/navigation"
import type { CatalogProduct } from "@/lib/catalog"
import "./anha-storefront.css"

const rooms = [
  { label: "Phòng khách", image: "living" },
  { label: "Phòng ngủ", image: "bedroom" },
  { label: "Phòng ăn", image: "dining" },
  { label: "Phòng làm việc", image: "office" },
  { label: "Phòng bếp", image: "kitchen" },
]

const benefits = [
  {
    title: "Chất liệu chọn lọc",
    detail: "Nội thất cho từng không gian",
    icon: "quality",
  },
  {
    title: "Thông tin bảo hành",
    detail: "Theo từng sản phẩm",
    icon: "payment",
  },
  {
    title: "Giao hàng tận nơi",
    detail: "Theo địa chỉ nhận hàng",
    icon: "shipping",
  },
  { title: "Hỗ trợ mua sắm", detail: "Kết nối với gian hàng", icon: "support" },
]

function CategoryHref({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return <Link href={{ pathname: "/", query: { q: label } }}>{children}</Link>
}

export function AnhaStorefront({
  children,
  search,
  searchAction,
}: {
  children: ReactNode
  search: string
  searchAction: string
}) {
  return (
    <div className="anha-shop">
      <header className="anha-shop-header">
        <div className="anha-shop-width anha-shop-header-inner">
          <Link href="/" className="text-[28px] font-bold">
            Anhà
          </Link>
          <details className="anha-category-menu">
            <summary>
              Danh mục sản phẩm{" "}
              <Image
                aria-hidden
                src="/anha-categories.svg"
                width={14}
                height={14}
                alt=""
              />
            </summary>
            <div>
              {rooms.map(({ label }) => (
                <CategoryHref key={label} label={label}>
                  {label}
                </CategoryHref>
              ))}
            </div>
          </details>
          <Link href="/seller">Kênh người bán</Link>
          <form role="search" action={searchAction}>
            <Image
              aria-hidden
              src="/anha-search.svg"
              width={16}
              height={16}
              alt=""
            />
            <input
              name="q"
              aria-label="Tìm sản phẩm"
              placeholder="Tìm ghế phong cách tối giản"
              defaultValue={search}
              maxLength={100}
              required
            />
            <button type="submit" className="sr-only">
              Tìm kiếm
            </button>
          </form>
          <Link href="/cart" aria-label="Giỏ hàng">
            <Image src="/anha-cart.svg" width={21} height={21} alt="" />
          </Link>
          <Link href="/notifications" aria-label="Thông báo">
            <Image
              src="/anha-notifications.svg"
              width={21}
              height={21}
              alt=""
            />
          </Link>
          <Link href="/login" aria-label="Đăng nhập">
            <Image src="/anha-account.svg" width={21} height={21} alt="" />
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="anha-shop-footer">
        <div className="anha-shop-width">
          <div>
            <strong className="text-[24px]">Anhà</strong>
            <p>Sàn thương mại điện tử nội thất tại Việt Nam.</p>
          </div>
          <div>
            <strong>Khám phá</strong>
            {rooms.slice(0, 3).map(({ label }) => (
              <CategoryHref key={label} label={label}>
                {label}
              </CategoryHref>
            ))}
          </div>
          <div>
            <strong>Tài khoản</strong>
            <Link href="/login">Đăng nhập</Link>
            <Link href="/register">Đăng ký</Link>
            <Link href="/cart">Giỏ hàng của tôi</Link>
            <Link href="/orders">Lịch sử đơn hàng</Link>
          </div>
          <div>
            <strong>Kênh người bán</strong>
            <Link href="/seller">Cửa hàng của tôi</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

export function Hero() {
  return (
    <div className="anha-hero">
      <Image
        src="/anha-home-banner.png"
        alt="Phòng khách với sofa và nội thất gỗ"
        fill
        priority
        sizes="100vw"
      />
    </div>
  )
}

export function HighlightedRooms() {
  return (
    <section className="anha-shop-width space-y-7">
      <div className="anha-benefits">
        {benefits.map(({ title, detail, icon }) => (
          <div key={title} className="flex items-center gap-3">
            <Image src={`/anha-${icon}.svg`} width={28} height={28} alt="" />
            <div>
              <strong className="block text-sm">{title}</strong>
              <small>{detail}</small>
            </div>
          </div>
        ))}
      </div>
      <div className="anha-featured">
        <div className="grid gap-3">
          {rooms.slice(1, 3).map((room) => (
            <FeaturedRoom key={room.image} {...room} />
          ))}
        </div>
        <div className="anha-featured-main">
          <h1>Danh mục nổi bật</h1>
          <FeaturedRoom {...rooms[0]!} />
        </div>
      </div>
    </section>
  )
}

function FeaturedRoom({ label, image }: { label: string; image: string }) {
  return (
    <CategoryHref label={label}>
      <div className="anha-room">
        <Image
          src={`/anha-${image}.png`}
          alt=""
          fill
          sizes="(max-width: 768px) 90vw, 55vw"
        />
        <span>{label}</span>
      </div>
    </CategoryHref>
  )
}

export function RoomNavigation() {
  return (
    <section className="anha-shop-width anha-room-navigation">
      <h2>Khám phá danh mục sản phẩm</h2>
      <div>
        {rooms.map(({ label, image }) => (
          <CategoryHref key={label} label={label}>
            <Image src={`/anha-${image}.png`} width={152} height={152} alt="" />
            <strong>{label}</strong>
          </CategoryHref>
        ))}
      </div>
    </section>
  )
}

const money = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
})

export function CatalogSection({
  title,
  products,
  status,
  next,
}: {
  title: string
  products: CatalogProduct[]
  status: "ready" | "error" | "unavailable"
  next?: { q?: string; cursor: string }
}) {
  return (
    <section className="anha-shop-width anha-catalog-section">
      <h2>{title}</h2>
      {status === "unavailable" && (
        <p role="status">
          Danh mục trực tuyến sẽ hiển thị khi API sản phẩm được mở.
        </p>
      )}
      {status === "error" && (
        <p role="alert">Không thể tải sản phẩm. Vui lòng thử lại sau.</p>
      )}
      {status === "ready" && !products.length && <p>Chưa tìm thấy sản phẩm.</p>}
      {products.length > 0 && (
        <ul className="anha-catalog-grid">
          {products.map((product) => (
            <li key={product.productId}>
              {product.image && /^https?:\/\//i.test(product.image) && (
                <div
                  className="anha-product-image"
                  style={{
                    backgroundImage: `url(${JSON.stringify(product.image)})`,
                  }}
                  role="img"
                  aria-label={product.name}
                />
              )}
              <div className="p-4">
                <h3 className="font-semibold">
                  <Link
                    href={`/products/${encodeURIComponent(product.productId)}`}
                  >
                    {product.name}
                  </Link>
                </h3>
                <p className="mt-1 font-semibold text-[#226e51]">
                  {money.format(BigInt(product.price))}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {next && (
        <Link className="anha-shop-more" href={{ pathname: "/", query: next }}>
          Xem thêm
        </Link>
      )}
    </section>
  )
}
