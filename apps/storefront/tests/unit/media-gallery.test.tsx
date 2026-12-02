import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import {
  isDisplayableMediaUrl,
  isVideoMediaUrl,
  MediaGallery,
} from "@shared/ui/components/media-gallery"

const IMAGE = "https://res.cloudinary.com/demo/image/upload/anha/a.jpg"
const VIDEO = "https://res.cloudinary.com/demo/video/upload/anha/clip"

describe("MediaGallery", () => {
  it("chỉ hiện ảnh thu nhỏ, không có liên kết hay chữ chứa đường dẫn", () => {
    const { container } = render(
      <MediaGallery
        urls={[IMAGE, VIDEO, "javascript:alert(1)"]}
        messages={{ item: "Bằng chứng {index}" }}
      />
    )

    expect(screen.getAllByRole("button")).toHaveLength(2)
    expect(screen.getByRole("button", { name: "Bằng chứng 1" })).toBeVisible()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(container).not.toHaveTextContent("cloudinary")
    expect(container).not.toHaveTextContent("javascript")
    expect(container.querySelector("img")).toHaveAttribute("src", IMAGE)
    expect(container.querySelector("video")).toHaveAttribute("src", VIDEO)
  })

  it("phóng to trên trang và chuyển qua lại giữa các tệp", async () => {
    const user = userEvent.setup()
    render(<MediaGallery urls={[IMAGE, VIDEO]} />)

    await user.click(screen.getByRole("button", { name: "Tệp 1" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("img", { name: "Tệp 1" })).toHaveAttribute(
      "src",
      IMAGE
    )
    expect(within(dialog).getByText("1/2")).toBeVisible()
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Tệp sau" }))
    expect(dialog.querySelector("video")).toHaveAttribute("src", VIDEO)
    expect(within(dialog).getByText("2/2")).toBeVisible()

    await user.click(within(dialog).getByRole("button", { name: "Tệp trước" }))
    expect(within(dialog).getByText("1/2")).toBeVisible()
  })

  it("không hiển thị gì khi không có tệp hợp lệ", () => {
    const { container } = render(<MediaGallery urls={["ftp://x/a.jpg"]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("nhận diện video và đường dẫn hiển thị được", () => {
    expect(isVideoMediaUrl("https://cdn.example/a.mp4?x=1")).toBe(true)
    expect(isVideoMediaUrl(VIDEO)).toBe(true)
    expect(isVideoMediaUrl(IMAGE)).toBe(false)
    expect(isDisplayableMediaUrl("/uploads/a.jpg")).toBe(true)
    expect(isDisplayableMediaUrl("//evil.example/a.jpg")).toBe(false)
    expect(isDisplayableMediaUrl("data:image/png;base64,AAA")).toBe(false)
  })
})
