import Image from "next/image"
import { getLocale, getTranslations } from "next-intl/server"
import type { ReactNode } from "react"

import { storefrontHref } from "@/lib/storefront-link"

// Khung trang xác thực người bán (frame seller/dang-ky, quen-mat-khau): ảnh ghép
// #AnhaSeller bên trái và form bên phải; liên kết quay về storefront.

const collage = [
  { src: "/anha-feature-living.jpg", className: "row-span-2" },
  { src: "/anha-photo-office.jpg", className: "col-span-2 row-span-2" },
  { src: "/anha-feature-dining.jpg", className: "row-span-3" },
  { src: "/anha-photo-kitchen.jpg", className: "row-span-2" },
  { src: "/anha-feature-bedroom.jpg", className: "col-span-2 row-span-2" },
  { src: "/anha-home-banner.png", className: "row-span-1" },
]

export async function AuthFrame({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  const [t, locale] = await Promise.all([
    getTranslations("account"),
    getLocale(),
  ])

  return (
    <div className="mx-auto w-[min(100%-2rem,1248px)] py-8 md:py-10">
      <a
        href={storefrontHref("/", locale)}
        className="text-sm font-semibold text-[#247456]"
      >
        ‹ {t("common.backToBuyer")}
      </a>
      <div className="mt-6 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_416px] lg:gap-16">
        <figure className="hidden lg:block" aria-label={t("seller.collageAlt")}>
          <figcaption className="mb-6 text-center">
            <span className="block text-xs text-[#6b6863]">
              {t("seller.invite")}
            </span>
            <span className="font-serif text-2xl text-[#252821]">
              {t("seller.hashtag")}
            </span>
          </figcaption>
          <div className="grid grid-flow-row-dense auto-rows-[64px] grid-cols-4 gap-2">
            {collage.map((item) => (
              <div
                key={item.src}
                className={`${item.className} relative overflow-hidden bg-[#f3efe9]`}
              >
                <Image
                  src={item.src}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 240px, 0px"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        </figure>
        <section className="w-full">
          <header className="mb-5 text-center">
            <h1 className="text-[32px] leading-tight font-bold tracking-tight text-[#252821]">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-3 text-left text-sm text-[#6b6863]">
                {subtitle}
              </p>
            )}
          </header>
          {children}
        </section>
      </div>
    </div>
  )
}
