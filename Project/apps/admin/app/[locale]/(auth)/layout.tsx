import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"
import { Link } from "@/i18n/navigation"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "meta" })
  return { title: t("login") }
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-[#f9f6f2] text-[#252922] scheme-light">
      <header className="flex min-h-20 items-center bg-[#efe4d6] px-[6.7vw] md:min-h-28">
        <Link href="/" className="flex items-baseline gap-3">
          <strong className="text-[28px]">Anhà</strong>
          <span className="text-sm">Nội bộ</span>
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[448px] px-4 pt-[clamp(4rem,9vw,8rem)] pb-16">
        {children}
      </main>
    </div>
  )
}
