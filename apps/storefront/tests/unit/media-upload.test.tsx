import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  MediaUpload,
  MediaUploadList,
  type UploadSignature,
} from "@shared/ui/components/media-upload"
import {
  buildUploadForm,
  describeAccept,
  formatBytes,
  mapUploadError,
  MediaUploadError,
  parseUploadResponse,
  sendUpload,
  validateFile,
} from "@shared/ui/lib/media-upload"

import { server } from "../mocks/server"

const UPLOAD_URL = "https://api.cloudinary.com/v1_1/demo/image/upload"

const signature: UploadSignature = {
  uploadUrl: UPLOAD_URL,
  cloudName: "demo",
  apiKey: "123456",
  timestamp: 1_700_000_000,
  signature: "abc123",
  publicId: "anha/tam/7/evidence/abc123",
  resourceType: "image",
  deliveryType: "upload",
  allowedFormats: ["jpg", "jpeg", "png", "webp"],
  maxBytes: 5 * 1024 * 1024,
}

function imageFile(name = "anh.png", type = "image/png", size = 1024) {
  return new File([new Uint8Array(size)], name, { type })
}

function fileInput(label = "Ảnh bằng chứng") {
  return screen.getByLabelText(label, { selector: "input" }) as HTMLInputElement
}

function chooseFile(file: File, label?: string) {
  fireEvent.change(fileInput(label), { target: { files: [file] } })
}

/** XHR giả để điều khiển tiến trình và phản hồi Cloudinary. */
class FakeXhr {
  static last: FakeXhr | null = null
  method = ""
  url = ""
  body: FormData | null = null
  status = 0
  responseText = ""
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = {
    onprogress: null,
  }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null

  constructor() {
    FakeXhr.last = this
  }
  open(method: string, url: string) {
    this.method = method
    this.url = url
  }
  send(body: FormData) {
    this.body = body
  }
  abort() {
    this.onabort?.()
  }
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({
      lengthComputable: true,
      loaded,
      total,
    } as ProgressEvent)
  }
  respond(status: number, body: unknown) {
    this.status = status
    this.responseText = JSON.stringify(body)
    this.onload?.()
  }
}

function useFakeXhr() {
  FakeXhr.last = null
  vi.stubGlobal("XMLHttpRequest", FakeXhr)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function SingleHarness({
  initial = null,
  requestSignature,
  onChange,
}: {
  initial?: string | null
  requestSignature: (purpose: string) => Promise<UploadSignature>
  onChange?: (value: string | null) => void
}) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <MediaUpload
      label="Ảnh bằng chứng"
      purpose="evidence"
      value={value}
      requestSignature={requestSignature}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

function ListHarness({
  initial = [],
  max,
  requestSignature = () => Promise.resolve(signature),
}: {
  initial?: string[]
  max: number
  requestSignature?: (purpose: string) => Promise<UploadSignature>
}) {
  const [value, setValue] = useState<string[]>(initial)
  return (
    <MediaUploadList
      label="Ảnh bằng chứng"
      purpose="review-image"
      max={max}
      value={value}
      requestSignature={requestSignature}
      onChange={setValue}
    />
  )
}

describe("helper media-upload", () => {
  it("kiểm tra định dạng theo accept và dung lượng", () => {
    const accept = "image/jpeg,image/png,image/webp"
    expect(validateFile(imageFile(), { accept, maxBytes: 2048 })).toBeNull()
    expect(
      validateFile(imageFile("a.gif", "image/gif"), { accept, maxBytes: 2048 })
    ).toBe("type")
    expect(
      validateFile(imageFile("a.png", "image/png", 4096), {
        accept,
        maxBytes: 2048,
      })
    ).toBe("size")
    expect(
      validateFile(imageFile("a.MP4", ""), { accept: ".mp4", maxBytes: 10 })
    ).toBe("size")
    expect(
      validateFile(imageFile("a.bin", "video/webm"), {
        accept: "video/*",
        maxBytes: 2048,
      })
    ).toBeNull()
  })

  it("định dạng dung lượng và danh sách định dạng dễ đọc", () => {
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MB")
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.5 MB")
    expect(formatBytes(800 * 1024)).toBe("800 KB")
    expect(describeAccept("image/jpeg, image/png,.webp")).toBe(
      "JPEG, PNG, WEBP"
    )
  })

  it("dựng form đúng tham số đã ký", () => {
    const file = imageFile()
    const form = buildUploadForm(file, {
      ...signature,
      deliveryType: "authenticated",
    })
    expect(form.get("file")).toBeInstanceOf(File)
    expect(form.get("api_key")).toBe("123456")
    expect(form.get("timestamp")).toBe("1700000000")
    expect(form.get("signature")).toBe("abc123")
    expect(form.get("public_id")).toBe("anha/tam/7/evidence/abc123")
    expect(form.get("allowed_formats")).toBe("jpg,jpeg,png,webp")
    expect(form.get("type")).toBe("authenticated")
  })

  it("gửi notification_url đã ký khi chữ ký có, bỏ qua khi không có", () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" })
    expect(buildUploadForm(file, signature).has("notification_url")).toBe(false)
    const notify =
      "https://api.anha.test/api/v1/uploads/cloudinary-notification"
    expect(
      buildUploadForm(file, { ...signature, notificationUrl: notify }).get(
        "notification_url"
      )
    ).toBe(notify)
  })

  it("đọc secure_url hoặc thông báo lỗi Cloudinary", () => {
    expect(
      parseUploadResponse(
        200,
        JSON.stringify({ secure_url: "https://x/y.png" })
      )
    ).toBe("https://x/y.png")
    expect(() =>
      parseUploadResponse(400, JSON.stringify({ error: { message: "Bad" } }))
    ).toThrow(expect.objectContaining({ code: "upload", detail: "Bad" }))
    expect(() => parseUploadResponse(200, "not json")).toThrow(
      expect.objectContaining({ code: "upload", detail: undefined })
    )
  })

  it("chuẩn hóa lỗi xin chữ ký", () => {
    expect(mapUploadError({ response: { status: 503 } }).code).toBe(
      "unavailable"
    )
    expect(
      mapUploadError({
        response: {
          status: 500,
          data: { error: { code: "UPLOAD_UNAVAILABLE" } },
        },
      }).code
    ).toBe("unavailable")
    expect(mapUploadError({ code: "UPLOAD_UNAVAILABLE" }).code).toBe(
      "unavailable"
    )
    expect(mapUploadError({ status: 503 }).code).toBe("unavailable")
    expect(mapUploadError({ code: "ERR_NETWORK" }).code).toBe("network")
    expect(mapUploadError({ request: {} }).code).toBe("network")
    const forbidden = mapUploadError({
      response: { status: 403, data: { error: { message: "Không có quyền" } } },
    })
    expect(forbidden.code).toBe("signature")
    expect(forbidden.detail).toBe("Không có quyền")
    expect(mapUploadError("lạ").code).toBe("signature")
    const original = new MediaUploadError("size")
    expect(mapUploadError(original)).toBe(original)
  })

  it("sendUpload báo tiến trình, lỗi mạng và hủy", async () => {
    useFakeXhr()
    const onProgress = vi.fn()
    const done = sendUpload(imageFile(), signature, { onProgress })
    FakeXhr.last!.progress(50, 200)
    FakeXhr.last!.respond(200, {
      secure_url: "https://res.cloudinary.com/a.png",
    })
    await expect(done).resolves.toBe("https://res.cloudinary.com/a.png")
    expect(onProgress).toHaveBeenCalledWith(25)
    expect(FakeXhr.last!.method).toBe("POST")
    expect(FakeXhr.last!.url).toBe(UPLOAD_URL)

    const failing = sendUpload(imageFile(), signature)
    FakeXhr.last!.onerror?.()
    await expect(failing).rejects.toMatchObject({ code: "network" })

    const controller = new AbortController()
    const aborted = sendUpload(imageFile(), signature, {
      signal: controller.signal,
    })
    controller.abort()
    await expect(aborted).rejects.toMatchObject({ code: "aborted" })

    await expect(
      sendUpload(imageFile(), signature, { signal: controller.signal })
    ).rejects.toMatchObject({ code: "aborted" })
  })
})

describe("MediaUpload", () => {
  it("tải ảnh lên Cloudinary (MSW) và gán secure_url", async () => {
    // Đọc body multipart dạng text: `request.formData()` của MSW lỗi trên
    // Node 24 (CI) với body gửi từ XHR, còn Node 22 thì không.
    let received = ""
    server.use(
      http.post(UPLOAD_URL, async ({ request }) => {
        received = await request.text()
        return HttpResponse.json({
          secure_url: "https://res.cloudinary.com/demo/image/upload/v1/a.png",
        })
      })
    )
    const requestSignature = vi.fn(() => Promise.resolve(signature))
    const onChange = vi.fn()
    render(
      <SingleHarness requestSignature={requestSignature} onChange={onChange} />
    )

    chooseFile(imageFile())

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        "https://res.cloudinary.com/demo/image/upload/v1/a.png"
      )
    )
    expect(requestSignature).toHaveBeenCalledWith("evidence")
    const field = (name: string) =>
      new RegExp(`name="${name}"\\r?\\n\\r?\\n([^\\r\\n]*)`).exec(received)?.[1]
    expect(field("signature")).toBe("abc123")
    expect(field("public_id")).toBe("anha/tam/7/evidence/abc123")
    expect(
      await screen.findByRole("img", { name: "Xem trước tệp 1" })
    ).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/demo/image/upload/v1/a.png"
    )
    expect(screen.getByText("Đã tải lên.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Thay tệp" })).toBeInTheDocument()
  })

  it("hiện thanh tiến trình trong lúc tải", async () => {
    useFakeXhr()
    const onChange = vi.fn()
    render(
      <SingleHarness
        requestSignature={() => Promise.resolve(signature)}
        onChange={onChange}
      />
    )

    chooseFile(imageFile())
    await waitFor(() => expect(FakeXhr.last).not.toBeNull())
    const xhr = FakeXhr.last!
    expect(xhr.body!.get("api_key")).toBe("123456")

    xhr.progress(40, 100)
    const bar = await screen.findByRole("progressbar", {
      name: "Tiến trình tải lên",
    })
    await waitFor(() => expect(bar).toHaveAttribute("aria-valuenow", "40"))
    expect(screen.getByText("Đang tải lên… 40%")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Chọn tệp" })).toBeDisabled()

    xhr.respond(200, { secure_url: "https://res.cloudinary.com/b.png" })
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith("https://res.cloudinary.com/b.png")
    )
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
  })

  it("báo lỗi sai định dạng và quá dung lượng mà không xin chữ ký", () => {
    const requestSignature = vi.fn(() => Promise.resolve(signature))
    render(<SingleHarness requestSignature={requestSignature} />)

    chooseFile(imageFile("a.gif", "image/gif"))
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Định dạng tệp không được hỗ trợ (JPEG, PNG, WEBP)."
    )

    chooseFile(imageFile("lon.png", "image/png", 6 * 1024 * 1024))
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tệp vượt quá dung lượng cho phép (5 MB)."
    )
    expect(requestSignature).not.toHaveBeenCalled()
  })

  it("báo chưa cấu hình khi API trả 503", async () => {
    const onChange = vi.fn()
    render(
      <SingleHarness
        requestSignature={() =>
          Promise.reject({
            response: {
              status: 503,
              data: { error: { code: "UPLOAD_UNAVAILABLE", message: "x" } },
            },
          })
        }
        onChange={onChange}
      />
    )

    chooseFile(imageFile())
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Chức năng tải tệp chưa được cấu hình. Vui lòng thử lại sau."
    )
    expect(onChange).not.toHaveBeenCalled()
  })

  it("hiện thông báo lỗi Cloudinary", async () => {
    server.use(
      http.post(UPLOAD_URL, () =>
        HttpResponse.json(
          { error: { message: "Invalid Signature" } },
          { status: 401 }
        )
      )
    )
    render(
      <SingleHarness requestSignature={() => Promise.resolve(signature)} />
    )

    chooseFile(imageFile())
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tải tệp thất bại. Invalid Signature"
    )
  })

  it("hiển thị URL có sẵn và cho xóa", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <SingleHarness
        initial="/images/seed/anh-cu.jpg"
        requestSignature={() => Promise.resolve(signature)}
        onChange={onChange}
      />
    )

    expect(
      screen.getByRole("img", { name: "Xem trước tệp 1" })
    ).toHaveAttribute("src", "/images/seed/anh-cu.jpg")
    expect(
      screen.getByRole("group", { name: "Ảnh bằng chứng" })
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Xóa" }))
    expect(onChange).toHaveBeenCalledWith(null)
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Chọn tệp" })).toBeEnabled()
  })

  it("xem trước video bằng thẻ video", () => {
    const { container } = render(
      <MediaUpload
        kind="video"
        label="Video"
        purpose="video"
        value="https://res.cloudinary.com/demo/video/upload/a.mp4"
        onChange={() => undefined}
        requestSignature={() => Promise.resolve(signature)}
      />
    )
    const video = container.querySelector("video")
    expect(video).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/demo/video/upload/a.mp4"
    )
    expect(video).toHaveAttribute("controls")
    expect(screen.getByText("MP4, WEBM · tối đa 50 MB")).toBeInTheDocument()
  })

  it("bố cục gọn giữ ảnh nhỏ và nút trong ô hẹp", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <MediaUpload
        compact
        label="Ảnh biến thể"
        purpose="variant-image"
        value="/images/seed/anh-cu.jpg"
        onChange={onChange}
        requestSignature={() => Promise.resolve(signature)}
      />
    )

    const preview = screen.getByRole("img", { name: "Xem trước tệp 1" })
    expect(preview.parentElement).toHaveClass("size-16")
    expect(screen.getByRole("button", { name: "Thay tệp" })).toBeEnabled()
    expect(screen.queryByText("hoặc kéo thả tệp vào đây")).toBeNull()

    await user.click(screen.getByRole("button", { name: "Xóa" }))
    expect(onChange).toHaveBeenCalledWith(null)
  })
})

describe("MediaUploadList", () => {
  it("thêm tệp, sắp xếp và xóa", async () => {
    let counter = 0
    server.use(
      http.post(UPLOAD_URL, () => {
        counter += 1
        return HttpResponse.json({
          secure_url: `https://res.cloudinary.com/demo/new-${counter}.png`,
        })
      })
    )
    const user = userEvent.setup()
    render(<ListHarness initial={["https://cdn.example/a.png"]} max={3} />)

    expect(screen.getByText("1/3 tệp")).toBeInTheDocument()
    chooseFile(imageFile())
    expect(
      await screen.findByRole("img", { name: "Xem trước tệp 2" })
    ).toHaveAttribute("src", "https://res.cloudinary.com/demo/new-1.png")
    expect(screen.getByText("2/3 tệp")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Đưa tệp 2 lên" }))
    expect(
      screen.getByRole("img", { name: "Xem trước tệp 1" })
    ).toHaveAttribute("src", "https://res.cloudinary.com/demo/new-1.png")
    expect(screen.getByRole("button", { name: "Đưa tệp 1 lên" })).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Xóa tệp 1" }))
    expect(screen.getAllByRole("img")).toHaveLength(1)
    expect(
      screen.getByRole("img", { name: "Xem trước tệp 1" })
    ).toHaveAttribute("src", "https://cdn.example/a.png")
  })

  it("giới hạn số tệp tối đa", async () => {
    let counter = 0
    server.use(
      http.post(UPLOAD_URL, () => {
        counter += 1
        return HttpResponse.json({
          secure_url: `https://res.cloudinary.com/demo/n-${counter}.png`,
        })
      })
    )
    const requestSignature = vi.fn(() => Promise.resolve(signature))
    render(
      <ListHarness
        initial={["https://cdn.example/a.png"]}
        max={2}
        requestSignature={requestSignature}
      />
    )

    fireEvent.change(fileInput(), {
      target: { files: [imageFile("1.png"), imageFile("2.png")] },
    })

    expect(await screen.findByText("Đã đạt tối đa 2 tệp.")).toBeInTheDocument()
    expect(screen.getAllByRole("img")).toHaveLength(2)
    expect(requestSignature).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByRole("button", { name: "Chọn tệp" })
    ).not.toBeInTheDocument()
  })
})
