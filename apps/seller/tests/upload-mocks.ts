import { fireEvent, screen } from "@testing-library/react"
import { http, HttpResponse } from "msw"

import { server } from "./mocks/server"

// Giả lập luồng tải lên: API xin chữ ký (`POST /uploads/signature`) và
// Cloudinary nhận tệp (XHR tới api.cloudinary.com), đều qua MSW.

const SIGNATURE_URL = "http://localhost:3000/api/v1/uploads/signature"
const CLOUDINARY = "https://api.cloudinary.com/v1_1/demo"
const MB = 1024 * 1024

/**
 * Đăng ký handler tải lên. Mỗi tệp nhận `secure_url` dạng
 * `https://res.cloudinary.com/demo/<image|video>/upload/v1/tep-<n>.<đuôi>`.
 * Trả danh sách body xin chữ ký để kiểm tra purpose và ngữ cảnh.
 */
export function mockUploads() {
  const signatureBodies: Record<string, unknown>[] = []
  let count = 0
  server.use(
    http.post(SIGNATURE_URL, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      signatureBodies.push(body)
      const video = body.purpose === "video"
      const kind = video ? "video" : "image"
      return HttpResponse.json({
        uploadUrl: `${CLOUDINARY}/${kind}/upload`,
        cloudName: "demo",
        apiKey: "123456",
        timestamp: 1_700_000_000,
        signature: "chu-ky",
        publicId: `anha/tam/7/${String(body.purpose)}/abc`,
        resourceType: kind,
        deliveryType: body.purpose === "identity" ? "authenticated" : "upload",
        allowedFormats: video
          ? ["mp4", "webm"]
          : ["jpg", "jpeg", "png", "webp"],
        maxBytes: video ? 50 * MB : 5 * MB,
      })
    }),
    http.post(`${CLOUDINARY}/:kind/upload`, ({ params }) => {
      count += 1
      const ext = params.kind === "video" ? "mp4" : "png"
      return HttpResponse.json({
        secure_url: `https://res.cloudinary.com/demo/${String(params.kind)}/upload/v1/tep-${count}.${ext}`,
      })
    })
  )
  return { signatureBodies }
}

/** URL Cloudinary mà tệp thứ `n` (tính từ 1) nhận được trong `mockUploads`. */
export function uploadedUrl(n: number, kind: "image" | "video" = "image") {
  return `https://res.cloudinary.com/demo/${kind}/upload/v1/tep-${n}.${kind === "video" ? "mp4" : "png"}`
}

/** Chọn tệp cho ô tải lên có nhãn `label` (input file ẩn mang aria-label). */
export function chooseFile(
  label: string,
  file = new File([new Uint8Array(1024)], "anh.png", { type: "image/png" })
) {
  fireEvent.change(
    screen.getByLabelText(label, { selector: 'input[type="file"]' }),
    { target: { files: [file] } }
  )
}

export function videoFile() {
  return new File([new Uint8Array(2048)], "video.mp4", { type: "video/mp4" })
}
