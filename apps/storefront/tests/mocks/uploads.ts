import { fireEvent, screen } from "@testing-library/react"
import { http, HttpResponse } from "msw"

import { server } from "./server"

// Giả lập luồng tải ảnh: API ký (`POST /uploads/signature`) rồi trình duyệt
// gửi tệp thẳng lên Cloudinary; mỗi lần tải trả một secure_url mới.

const SIGNATURE_URL = "http://localhost:3000/api/v1/uploads/signature"
const UPLOAD_URL = "https://api.cloudinary.com/v1_1/demo/image/upload"

export function mockImageUploads(prefix = "anh") {
  const signatureBodies: unknown[] = []
  let count = 0
  server.use(
    http.post(SIGNATURE_URL, async ({ request }) => {
      signatureBodies.push(await request.json())
      return HttpResponse.json({
        uploadUrl: UPLOAD_URL,
        cloudName: "demo",
        apiKey: "123456",
        timestamp: 1_700_000_000,
        signature: "abc123",
        publicId: `anha/tam/7/evidence/${prefix}-${signatureBodies.length}`,
        resourceType: "image",
        deliveryType: "upload",
        allowedFormats: ["jpg", "jpeg", "png", "webp"],
        maxBytes: 5 * 1024 * 1024,
      })
    }),
    http.post(UPLOAD_URL, () => {
      count += 1
      return HttpResponse.json({
        secure_url: uploadedUrl(prefix, count),
      })
    })
  )
  return { signatureBodies }
}

/** URL Cloudinary trả về cho lần tải thứ `index` (bắt đầu từ 1). */
export function uploadedUrl(prefix: string, index: number) {
  return `https://res.cloudinary.com/demo/image/upload/v1/${prefix}-${index}.png`
}

/** Chọn một ảnh PNG nhỏ cho ô tải tệp có nhãn `label`. */
export function chooseImage(
  label: string,
  container: HTMLElement = document.body
) {
  const input = screen
    .getAllByLabelText(label, { selector: "input" })
    .find((element) => container.contains(element)) as HTMLInputElement
  const file = new File([new Uint8Array(1024)], "anh.png", {
    type: "image/png",
  })
  fireEvent.change(input, { target: { files: [file] } })
}
