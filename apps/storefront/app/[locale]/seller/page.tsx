import { Link } from "@/i18n/navigation"
import { getSellerResource, storeList } from "@/lib/seller-resources"

const labels = {
  HoatDong: "Đang hoạt động",
  TamDong: "Tạm đóng",
  BiKhoa: "Bị khóa",
}

export default async function SellerPage() {
  const { data, error } = await getSellerResource("stores", storeList)
  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          Cửa hàng của tôi
        </h1>
        <p className="mt-2 text-sm text-[#655f57]">
          Quản lý các cửa hàng nội thất bạn sở hữu trên Anhà.
        </p>
      </div>
      {error && (
        <p
          role="status"
          className="rounded-lg border border-[#dfd4c6] bg-[#f1ede7] p-5"
        >
          {error}
        </p>
      )}
      {data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#dfd4c6] bg-[#f1ede7] p-4">
              <dt className="text-sm">Tổng số cửa hàng</dt>
              <dd className="text-xl font-semibold">{data.total}</dd>
            </div>
            <div className="rounded-lg border border-[#dfd4c6] bg-[#f1ede7] p-4">
              <dt className="text-sm">Đang hoạt động trên trang</dt>
              <dd className="text-xl font-semibold">
                {
                  data.items.filter((store) => store.status === "HoatDong")
                    .length
                }
              </dd>
            </div>
          </dl>
          <ul className="space-y-4">
            {data.items.map((store) => (
              <li
                key={store.storeId}
                className="rounded-lg border border-[#dfd4c6] bg-[#f1ede7] p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-semibold">{store.name}</h2>
                    <p className="text-sm text-[#655f57]">
                      {store.code ?? "Chờ cấp mã"} · {store.province}
                    </p>
                  </div>
                  <span className="rounded bg-[#e3eee7] px-2 py-1 text-sm text-[#21664e]">
                    {labels[store.status]}
                  </span>
                </div>
                <div className="mt-4 flex gap-3 text-sm">
                  <Link
                    className="rounded-full bg-[#65b99e] px-3 py-2 font-semibold"
                    href={{
                      pathname: "/seller/products",
                      query: { store: store.storeId },
                    }}
                  >
                    Quản lý sản phẩm
                  </Link>
                  <Link
                    className="rounded-full border border-[#ded3c6] px-3 py-2"
                    href={{
                      pathname: "/seller/orders",
                      query: { store: store.storeId },
                    }}
                  >
                    Xem đơn hàng
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          {!data.items.length && <p>Bạn chưa có cửa hàng.</p>}
        </>
      )}
    </section>
  )
}
