import type { Provider } from "@nestjs/common"
import { CloudinaryConfigService } from "../src/modules/media/cloudinary-config.service.js"
import {
  CLOUDINARY_FETCH,
  type CloudinaryFetch,
  MediaService,
} from "../src/modules/media/media.service.js"

// Cloudinary giả cho kiểm thử: ghi lại lời gọi rename, không ra mạng.

export const TEST_CLOUD = "anha-test"
export const TEST_CLOUD_SECRET = "test-only-cloudinary-secret"
export const cloudinaryEnv = {
  CLOUDINARY_CLOUD_NAME: TEST_CLOUD,
  CLOUDINARY_API_KEY: "test-key",
  CLOUDINARY_API_SECRET: TEST_CLOUD_SECRET,
}

type RenameCall = {
  url: string
  params: Record<string, string>
}

/**
 * fetch giả: rename thành công trả secure_url theo public_id đích kèm `bytes`
 * (dung lượng giả theo public_id nguồn), destroy trả `{ result: "ok" }`; `fail`
 * làm mọi lời gọi lỗi 500.
 */
export function fakeCloudinary() {
  const state = {
    calls: [] as RenameCall[],
    fail: false,
    /** Dung lượng Cloudinary báo cho tệp nguồn; mặc định 1 KB. */
    bytes: (() => 1024) as (fromPublicId: string) => number,
    fetch: (async (url, init) => {
      const params = Object.fromEntries(new URLSearchParams(init.body))
      state.calls.push({ url, params })
      if (state.fail) return { ok: false, status: 500, json: async () => ({}) }
      const [, , , , cloud, resource, action] = url.split("/")
      if (action === "destroy")
        return { ok: true, status: 200, json: async () => ({ result: "ok" }) }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          secure_url: `https://res.cloudinary.com/${cloud}/${resource}/${params.type}/v2/${params.to_public_id}.jpg`,
          bytes: state.bytes(params.from_public_id ?? ""),
        }),
      }
    }) as CloudinaryFetch,
  }
  return state
}

/** URL tạm của người dùng trên cloud kiểm thử. */
export const tempUrl = (userId: bigint | string, name: string) =>
  `https://res.cloudinary.com/${TEST_CLOUD}/image/upload/v1/anha/tam/${userId}/${name}.jpg`

const testCloudinaryConfig = {
  cloudName: TEST_CLOUD,
  apiKey: "test-key",
  apiSecret: TEST_CLOUD_SECRET,
}

/**
 * Provider cấu hình Cloudinary + MediaService dùng fetch giả. Truyền `configured`
 * để dùng khóa kiểm thử thay vì đọc ConfigService của bộ thử.
 */
export function mediaProviders(
  fetch: CloudinaryFetch = fakeCloudinary().fetch,
  configured = false
): Provider[] {
  return [
    configured
      ? {
          provide: CloudinaryConfigService,
          useValue: { get: () => testCloudinaryConfig },
        }
      : CloudinaryConfigService,
    MediaService,
    { provide: CLOUDINARY_FETCH, useValue: fetch },
  ]
}
