import { defineConfig } from "orval"

const client = (audience: string) => ({
  input: { target: "../api-spec/generated/" + audience + "-openapi.yaml" },
  output: {
    target: "./src/generated/" + audience + "/api.ts",
    schemas: "./src/generated/" + audience + "/models",
    client: "react-query" as const,
    httpClient: "axios" as const,
    mode: "single" as const,
    // Sinh tham số header (vd. Idempotency-Key của POST /orders) thành đối số có kiểu.
    headers: true,
    prettier: true,
    // Mã sinh ra được Next (Turbopack) bundle: khai báo Bundler để orval không tự thêm đuôi
    // `.js` theo tsconfig NodeNext ở root (Turbopack không ánh xạ `.js` sang tệp `.ts`).
    tsconfig: {
      compilerOptions: {
        module: "ESNext" as const,
        moduleResolution: "Bundler" as const,
      },
    },
    override: {
      mutator: {
        path: "./src/lib/axios-instance.ts",
        name: "customAxiosInstance",
      },
      query: { signal: true },
    },
  },
})

export default defineConfig({ shop: client("shop"), admin: client("admin") })
