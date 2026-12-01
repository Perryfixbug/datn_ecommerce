import { getTranslations } from "next-intl/server"

import { AddressBook } from "@/components/account/address-book"

export async function generateMetadata() {
  const t = await getTranslations("account.meta")
  return { title: t("addresses") }
}

export default function Page() {
  return <AddressBook />
}
