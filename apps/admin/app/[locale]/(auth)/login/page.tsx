import { Suspense } from "react"

import { LoginForm } from "@/components/admin-shell/login-form"

export default function LoginPage() {
  // useSearchParams trong form cần ranh giới Suspense khi prerender.
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
