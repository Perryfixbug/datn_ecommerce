import { getTranslations } from "next-intl/server"

import { CategoryScreen } from "@/components/admin-content/category-screen"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({
    locale,
    namespace: "adminContent.categories",
  })
  return { title: t("title") }
}

export default function CategoriesPage() {
  return <CategoryScreen />
}
