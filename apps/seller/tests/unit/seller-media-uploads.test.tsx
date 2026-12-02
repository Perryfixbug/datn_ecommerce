import { http, HttpResponse } from "msw"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { ProductForm } from "@/components/seller-catalog/product-form"
import { VariantManager } from "@/components/seller-catalog/variant-manager"
import type { SellerProductsProduct } from "@/components/seller-catalog/catalog-types"
import {
  SellerVideoCreate,
  SellerVideoEdit,
} from "@/components/seller-growth/video-form"
import { SellerDecoration } from "@/components/seller/seller-decoration"
import { SellerStoreInfo } from "@/components/seller/seller-store-info"
import { uploadSignatureBody } from "@/components/seller/use-seller-upload"

import seller from "../../messages/vi/seller.json"
import sellerCatalog from "../../messages/vi/sellerCatalog.json"
import sellerGrowth from "../../messages/vi/sellerGrowth.json"
import { server } from "../mocks/server"
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils"
import {
  chooseFile,
  mockUploads,
  uploadedUrl,
  videoFile,
} from "../upload-mocks"

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))
// Cửa hàng đang chọn lưu trong cookie phiên (provider ở layout).
vi.mock("@/components/seller/selected-store", () => ({
  useSelectedStoreId: () => "5",
  useSelectStore: () => vi.fn(),
}))
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children: ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"}>{children}</a>
  ),
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

const API = "http://localhost:3000/api/v1/seller/stores"

function render(ui: ReactNode) {
  return renderWithProviders(
    <NextIntlClientProvider
      locale="vi"
      messages={{ ...seller, ...sellerCatalog, ...sellerGrowth }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {ui}
    </NextIntlClientProvider>
  )
}

const storeSummary = {
  storeId: "5",
  name: "Nội thất Mộc",
  code: "CH0005",
  province: "Hà Nội",
  status: "HoatDong",
  verificationStatus: "DaXacMinh",
}

const storeDetails = {
  ...storeSummary,
  imageUrl: null,
  description: null,
  ward: "Phường Ba Đình",
  address: "12 Kim Mã",
  phone: "0901234567",
  rejectionReason: null,
}

/** Gửi PATCH/POST tới `url` và ghi lại body; trả `reply` hoặc chính body. */
function capture(
  method: "patch" | "post",
  url: string,
  reply?: (body: Record<string, unknown>) => unknown
) {
  const bodies: Record<string, unknown>[] = []
  server.use(
    http[method](url, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      bodies.push(body)
      return HttpResponse.json((reply ? reply(body) : body) as never)
    })
  )
  return bodies
}

describe("uploadSignatureBody", () => {
  it("chỉ gửi ngữ cảnh có giá trị", () => {
    expect(
      uploadSignatureBody("product-image", {
        storeCode: " CH0005 ",
        productCode: null,
        videoId: "",
        caseCode: undefined,
      })
    ).toEqual({ purpose: "product-image", storeCode: "CH0005" })
    expect(uploadSignatureBody("identity")).toEqual({ purpose: "identity" })
  })
})

describe("thông tin cửa hàng", () => {
  it("tải ảnh đại diện vào thư mục cửa hàng và gửi URL khi lưu", async () => {
    const { signatureBodies } = mockUploads()
    server.use(http.get(`${API}/5`, () => HttpResponse.json(storeDetails)))
    const bodies = capture("patch", `${API}/5`, (body) => ({
      ...storeDetails,
      ...body,
    }))
    render(<SellerStoreInfo />)

    await screen.findByDisplayValue("Nội thất Mộc")
    chooseFile("Ảnh đại diện")
    await screen.findByRole("img", { name: "Xem trước tệp 1" })
    expect(signatureBodies).toEqual([
      { purpose: "store-image", storeCode: "CH0005" },
    ])

    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      name: "Nội thất Mộc",
      description: null,
      imageUrl: uploadedUrl(1),
    })
  })

  it("báo chưa cấu hình khi API ký trả 503", async () => {
    server.use(
      http.get(`${API}/5`, () => HttpResponse.json(storeDetails)),
      http.post("http://localhost:3000/api/v1/uploads/signature", () =>
        HttpResponse.json(
          { error: { code: "UPLOAD_UNAVAILABLE", message: "x" } },
          { status: 503 }
        )
      )
    )
    render(<SellerStoreInfo />)

    await screen.findByDisplayValue("Nội thất Mộc")
    chooseFile("Ảnh đại diện")
    expect(
      await screen.findByText(
        "Chức năng tải tệp chưa được cấu hình. Vui lòng thử lại sau."
      )
    ).toBeInTheDocument()
  })
})

describe("trang trí cửa hàng", () => {
  it("tải ảnh bìa và thêm banner rồi gửi danh sách URL", async () => {
    const { signatureBodies } = mockUploads()
    const device = {
      coverTemplate: "wide",
      coverImageUrl: null,
      bannerUrls: ["https://cdn.anha.vn/banner-cu.jpg"],
      featuredProductIds: [],
    }
    const appearance = { desktop: device, mobile: device, categoryIds: [] }
    server.use(
      http.get(`${API}/5`, () => HttpResponse.json(storeDetails)),
      http.get(`${API}/5/appearance`, () => HttpResponse.json(appearance)),
      http.get(`${API}/5/catalog/categories`, () =>
        HttpResponse.json({ items: [] })
      ),
      http.get(`${API}/5/products`, () =>
        HttpResponse.json({ items: [], nextCursor: null })
      )
    )
    const bodies = capture("patch", `${API}/5/appearance`, (body) => ({
      ...body,
      categoryIds: [],
    }))
    render(<SellerDecoration />)

    expect(await screen.findByText("1/10 tệp")).toBeInTheDocument()
    // Đợi mã shop để chữ ký trỏ vào thư mục cửa hàng.
    await screen.findByText("Nội thất Mộc")
    chooseFile("Ảnh bìa")
    await waitFor(() => expect(signatureBodies).toHaveLength(1))
    chooseFile("Ảnh banner (tối đa 10 ảnh)")
    expect(await screen.findByText("2/10 tệp")).toBeInTheDocument()
    expect(signatureBodies).toEqual([
      { purpose: "store-banner", storeCode: "CH0005" },
      { purpose: "store-banner", storeCode: "CH0005" },
    ])

    fireEvent.click(screen.getByRole("button", { name: "Lưu và áp dụng" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]!.desktop).toEqual({
      coverTemplate: "wide",
      coverImageUrl: uploadedUrl(1),
      bannerUrls: ["https://cdn.anha.vn/banner-cu.jpg", uploadedUrl(2)],
      featuredProductIds: [],
    })
    expect(bodies[0]!.mobile).toEqual({
      ...device,
      bannerUrls: ["https://cdn.anha.vn/banner-cu.jpg"],
    })
  })
})

const product = {
  productId: "9",
  name: "Ghế bành Ôm",
  categoryId: "12",
  code: "SP0009",
  price: "4290000",
  stock: 3,
  variantCount: 1,
  status: "DangBan",
  moderationStatus: "DaDuyet",
  description: "Ghế gỗ sồi.",
  imageUrls: ["https://cdn.anha.vn/ghe-1.jpg"],
  shopCategoryIds: [],
  tags: [],
  specifications: [],
  variants: [
    {
      variantId: "91",
      version: 1,
      name: "Vải bố kem",
      attributes: "Màu: Kem",
      price: "4290000",
      stock: 3,
      imageUrl: null,
      wholesaleTiers: [],
    },
  ],
} as unknown as SellerProductsProduct

describe("sản phẩm", () => {
  it("chỉnh sửa: thêm ảnh vào thư mục sản phẩm và gửi danh sách ảnh", async () => {
    const { signatureBodies } = mockUploads()
    const bodies = capture("patch", `${API}/5/products/9`, () => product)
    render(<ProductForm storeId="5" mode="edit" product={product} />)

    expect(screen.getByText("1/10 tệp")).toBeInTheDocument()
    chooseFile("Ảnh sản phẩm")
    expect(await screen.findByText("2/10 tệp")).toBeInTheDocument()
    expect(signatureBodies).toEqual([
      { purpose: "product-image", productCode: "SP0009" },
    ])

    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]!.imageUrls).toEqual([
      "https://cdn.anha.vn/ghe-1.jpg",
      uploadedUrl(1),
    ])
  })

  it("chỉnh sửa: xóa hết ảnh thì báo cần ít nhất một ảnh", async () => {
    const bodies = capture("patch", `${API}/5/products/9`, () => product)
    render(<ProductForm storeId="5" mode="edit" product={product} />)

    fireEvent.click(screen.getByRole("button", { name: "Xóa tệp 1" }))
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))
    expect(await screen.findByText("0/10 tệp")).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Chọn tệp" })).toHaveAttribute(
        "aria-invalid",
        "true"
      )
    )
    expect(bodies).toHaveLength(0)
  })

  it("thêm biến thể kèm ảnh tải lên", async () => {
    const { signatureBodies } = mockUploads()
    const bodies = capture(
      "post",
      `${API}/5/products/9/variants`,
      () => product
    )
    render(<VariantManager storeId="5" product={product} />)

    fireEvent.click(screen.getByRole("button", { name: "Thêm biến thể" }))
    fireEvent.change(screen.getByLabelText("Giá trị"), {
      target: { value: "Xanh" },
    })
    fireEvent.change(screen.getByLabelText("Tên biến thể"), {
      target: { value: "Vải bố xanh" },
    })
    fireEvent.change(screen.getByLabelText("Giá bán (₫)"), {
      target: { value: "4390000" },
    })
    fireEvent.change(screen.getByLabelText("Tồn kho"), {
      target: { value: "2" },
    })
    chooseFile("Ảnh")
    await screen.findByRole("img", { name: "Xem trước tệp 1" })
    expect(signatureBodies).toEqual([
      { purpose: "variant-image", productCode: "SP0009" },
    ])

    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      name: "Vải bố xanh",
      attributes: "Màu: Xanh",
      price: "4390000",
      stock: 2,
      imageUrl: uploadedUrl(1),
    })
  })
})

const video = {
  videoId: "31",
  title: "Sofa mới",
  caption: null,
  videoUrl: "https://res.cloudinary.com/demo/video/upload/v1/cu.mp4",
  coverImageUrl: "https://res.cloudinary.com/demo/video/upload/so_1/cu.jpg",
  products: [],
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
}

function useStoreApi() {
  server.use(
    http.get(API, () => HttpResponse.json({ items: [storeSummary], total: 1 })),
    http.get(`${API}/5/products`, () =>
      HttpResponse.json({ items: [], nextCursor: null })
    )
  )
}

describe("video ngắn", () => {
  it("đăng video tải lên, ảnh bìa để trống gửi null", async () => {
    const { signatureBodies } = mockUploads()
    useStoreApi()
    const bodies = capture("post", `${API}/5/short-videos`, () => video)
    render(<SellerVideoCreate />)

    fireEvent.change(await screen.findByLabelText("Tiêu đề"), {
      target: { value: "Sofa mới" },
    })
    expect(
      screen.getByText(
        /Để trống thì hệ thống tự lấy khung hình từ video đã tải lên/
      )
    ).toBeInTheDocument()
    chooseFile("Video", videoFile())
    await waitFor(() =>
      expect(document.querySelector("video")).toHaveAttribute(
        "src",
        uploadedUrl(1, "video")
      )
    )
    expect(signatureBodies).toEqual([{ purpose: "video", storeCode: "CH0005" }])

    fireEvent.click(screen.getByRole("button", { name: "Đăng video" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      title: "Sofa mới",
      caption: null,
      videoUrl: uploadedUrl(1, "video"),
      coverImageUrl: null,
      productIds: [],
    })
  })

  it("báo cần ảnh bìa khi API trả COVER_IMAGE_REQUIRED", async () => {
    useStoreApi()
    server.use(
      http.get(`${API}/5/short-videos/31`, () =>
        HttpResponse.json({
          ...video,
          videoUrl: "https://videos.example.com/a.mp4",
        })
      ),
      http.patch(`${API}/5/short-videos/31`, () =>
        HttpResponse.json(
          { error: { code: "COVER_IMAGE_REQUIRED", message: "x" } },
          { status: 400 }
        )
      )
    )
    render(<SellerVideoEdit videoId="31" />)

    // Nút "Xóa" thứ hai thuộc ô ảnh bìa (sau ô video); bỏ ảnh bìa để gửi null.
    const removes = await screen.findAllByRole("button", { name: "Xóa" })
    expect(removes).toHaveLength(2)
    fireEvent.click(removes[1]!)
    expect(screen.getAllByRole("button", { name: "Xóa" })).toHaveLength(1)
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))
    expect(
      await screen.findByText(
        "Video này không do hệ thống lưu trữ nên cần tải ảnh bìa."
      )
    ).toBeInTheDocument()
  })

  it("sửa video: ảnh bìa mới vào thư mục video", async () => {
    const { signatureBodies } = mockUploads()
    useStoreApi()
    server.use(
      http.get(`${API}/5/short-videos/31`, () => HttpResponse.json(video))
    )
    const bodies = capture("patch", `${API}/5/short-videos/31`, () => video)
    render(<SellerVideoEdit videoId="31" />)

    await screen.findByDisplayValue("Sofa mới")
    chooseFile("Ảnh bìa (tùy chọn)")
    await waitFor(() => expect(signatureBodies).toHaveLength(1))
    expect(signatureBodies[0]).toEqual({
      purpose: "video-cover",
      storeCode: "CH0005",
      videoId: "31",
    })
    await waitFor(() =>
      expect(
        screen.getAllByRole("img", { name: "Xem trước tệp 1" })[0]
      ).toHaveAttribute("src", uploadedUrl(1))
    )

    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }))
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({
      videoUrl: video.videoUrl,
      coverImageUrl: uploadedUrl(1),
    })
  })
})
