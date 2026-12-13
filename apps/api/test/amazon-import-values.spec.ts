import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  assignNewSeedStores,
  assignSeedStores,
  brandKey,
  brandName,
  categorySegments,
  cleanText,
  effectiveReviewQuota,
  imageUrls,
  inProductScope,
  isFurniture,
  measurementSpecs,
  normalizeAsin,
  packageFromMeasurements,
  parseAsinAllowlist,
  parseCategoryOverrides,
  parseReviewerAllowlist,
  parseTitleOverrides,
  parseUsdPrice,
  productMeasurements,
  resolveCategoryPath,
  reviewQuota,
  reviewerInScope,
  reviewerName,
  reviewText,
  seedStoreIndex,
  seedStoreProfile,
  stableId,
  toMetricText,
  truncate,
  usdToVnd,
} from "../scripts/amazon-import-values.js"

describe("Amazon import values", () => {
  it("strips HTML and decodes entities", () => {
    expect(cleanText("Sofa &amp; Chair &quot;Oak&quot; &#8211; 2&#x2F;3")).toBe(
      'Sofa & Chair "Oak" – 2/3'
    )
    expect(cleanText("<b>Solid</b>   wood<script>x()</script>")).toBe(
      "Solid wood"
    )
    expect(
      cleanText(["Line one", "", "Line <br/>two"], { multiline: true })
    ).toBe("Line one\nLine\ntwo")
    expect(cleanText(["A", "B"])).toBe("A B")
    expect(cleanText({ nested: true })).toBe("")
    expect(cleanText("&unknown; &#0;")).toBe("&unknown; &#0;")
  })

  it("truncates with an ellipsis only when needed", () => {
    expect(truncate("short", 10)).toBe("short")
    expect(truncate("abcdefghij", 5)).toBe("abcd…")
  })

  it("parses USD prices and ignores garbage", () => {
    expect(parseUsdPrice("$24.99")).toBe(24.99)
    expect(parseUsdPrice("$1,299.00")).toBe(1299)
    expect(parseUsdPrice("$10.00 - $20.00")).toBe(10)
    expect(parseUsdPrice("15.5")).toBe(15.5)
    expect(parseUsdPrice("")).toBeNull()
    expect(parseUsdPrice("$0.00")).toBeNull()
    expect(parseUsdPrice(".a-box-inner{background-color:#fff;}")).toBeNull()
    expect(parseUsdPrice(undefined)).toBeNull()
  })

  it("converts USD to VND rounded to thousands", () => {
    expect(usdToVnd(24.99, 25000)).toBe(625000)
    expect(usdToVnd(0.01, 25000)).toBeNull()
  })

  it("collects unique https image URLs, high resolution first", () => {
    expect(
      imageUrls({
        imageURLHighRes: ["https://img/a-large.jpg", "not a url"],
        imageURL: ["http://img/a.jpg", "https://img/a-large.jpg"],
        image: 42,
      })
    ).toEqual(["https://img/a-large.jpg", "https://img/a.jpg"])
    expect(imageUrls({})).toEqual([])
    expect(
      imageUrls({
        images: Array.from({ length: 20 }, (_, i) => `https://i/${i}`),
      })
    ).toHaveLength(9)
  })

  it("normalizes brand names without lowercasing them", () => {
    expect(brandName("Visit the Ashley Furniture Store")).toBe(
      "Ashley Furniture"
    )
    expect(brandName("by  Zinus")).toBe("Zinus")
    expect(brandName("Brand: IKEA")).toBe("IKEA")
    expect(brandName("Unknown")).toBe("")
    expect(brandKey("  Ashley   Furniture ")).toBe("ashley furniture")
  })

  it("splits Amazon category paths into clean segments", () => {
    expect(
      categorySegments({
        category: [["Home &amp; Kitchen", "Furniture"], "Sofas & Couches"],
      })
    ).toEqual(["Home & Kitchen", "Furniture", "Sofas & Couches"])
    expect(
      categorySegments({ categories: "Home > Furniture | Beds/Frames" })
    ).toEqual(["Home", "Furniture", "Beds", "Frames"])
    expect(categorySegments({ main_cat: "Amazon Home" })).toEqual([
      "Amazon Home",
    ])
    expect(categorySegments({ category: { bad: true } })).toEqual([])
  })

  it("keeps only products under the Furniture branch", () => {
    expect(
      isFurniture({
        category: ["Home & Kitchen", "Furniture", "Living Room Furniture"],
      })
    ).toBe(true)
    expect(isFurniture({ categories: "Home > FURNITURE > Beds" })).toBe(true)
    expect(
      isFurniture({ category: ["Home & Kitchen", "Kitchen & Dining", "Pans"] })
    ).toBe(false)
    expect(
      isFurniture({ category: ["Home & Kitchen", "Living Room Furniture"] })
    ).toBe(false)
    expect(isFurniture({})).toBe(false)
  })

  it("replaces generic reviewer names", () => {
    expect(reviewerName({ reviewerName: "Jane D." }, "A2XYZ123")).toBe(
      "Jane D."
    )
    expect(reviewerName({ reviewerName: "Amazon Customer" }, "A2XYZ123")).toBe(
      "Khách hàng XYZ123"
    )
    expect(reviewerName({}, "abc")).toBe("Khách hàng ABC")
  })

  it("combines review summary and body", () => {
    expect(
      reviewText({ summary: "Great", reviewText: "Sturdy &amp; nice" })
    ).toBe("Great\nSturdy & nice")
    expect(reviewText({ summary: "Great", reviewText: "Great chair" })).toBe(
      "Great chair"
    )
    expect(reviewText({ summary: "Only summary" })).toBe("Only summary")
    expect(reviewText({})).toBe("")
  })
  it("splits products into seed stores grouped by brand", () => {
    const items = [
      { asin: "B3", brand: "Zinus" },
      { asin: "B1", brand: "ashley" },
      { asin: "B4", brand: "Zinus" },
      { asin: "B2", brand: "Ashley " },
      { asin: "B5", brand: "" },
    ]
    const result = assignSeedStores(items, 2)
    expect(result.storeCount).toBe(3)
    expect(
      result.items.map(({ item, storeIndex }) => [item.asin, storeIndex])
    ).toEqual([
      ["B5", 0],
      ["B1", 0],
      ["B2", 1],
      ["B3", 1],
      ["B4", 2],
    ])
    expect(assignSeedStores([...items].reverse(), 2)).toEqual(result)
    expect(assignSeedStores([], 100)).toEqual({ storeCount: 0, items: [] })
    expect(() => assignSeedStores(items, 0)).toThrow()
    expect(() => assignSeedStores(items, 1.5)).toThrow()
  })

  it("builds stable, unique seed store profiles", () => {
    const provinces = [
      { code: "01", name: "Hà Nội", wards: [["00001", "Phường Ba Đình"]] },
      {
        code: "79",
        name: "TP. Hồ Chí Minh",
        wards: [["26734", "Phường Sài Gòn"]],
      },
      { code: "99", name: "Trống", wards: [] },
    ] as { code: string; name: string; wards: [string, string][] }[]
    const first = seedStoreProfile(0, provinces)
    expect(seedStoreProfile(0, provinces)).toEqual(first)
    expect(first.code).toBe("SEED001")
    expect(first.email).toBe("seed-shop-001@anha.test")
    expect(["01", "79"]).toContain(first.provinceCode)
    expect(first.description).toContain("Sản phẩm mẫu")
    const names = Array.from(
      { length: 80 },
      (_, index) => seedStoreProfile(index, provinces).storeName
    )
    expect(new Set(names).size).toBe(80)
    expect(() => seedStoreProfile(0, [])).toThrow()
  })

  it("caps reviews per product, counting reviews from earlier runs", () => {
    const quota = reviewQuota(3)
    expect(quota.known("A")).toBe(false)
    quota.start("A", 2)
    quota.start("A", 0)
    expect(quota.known("A")).toBe(true)
    expect(quota.full("A")).toBe(false)
    quota.add("A")
    expect(quota.full("A")).toBe(true)
    quota.start("B", 0)
    expect(quota.full("B")).toBe(false)
  })

  it("does not cap reviews when no per-product limit is set", () => {
    const quota = reviewQuota(undefined)
    quota.start("A", 10_000)
    expect(quota.full("A")).toBe(false)
  })

  it("reads ASIN allowlists, upper-casing and de-duplicating", () => {
    const asins = parseAsinAllowlist([
      " b00abc1234 ",
      "B00ABC1234",
      "0123456789",
    ])
    expect([...asins]).toEqual(["B00ABC1234", "0123456789"])
    expect(normalizeAsin(" b00abc1234")).toBe("B00ABC1234")
  })

  it("rejects malformed ASIN allowlists with a Vietnamese message", () => {
    expect(() => parseAsinAllowlist({ asins: [] })).toThrow(/mảng JSON/)
    expect(() => parseAsinAllowlist([])).toThrow(/không có phần tử/)
    expect(() => parseAsinAllowlist(["B00ABC1234", ""])).toThrow(
      /phần tử thứ 2/
    )
    expect(() => parseAsinAllowlist([1234567890])).toThrow(/phần tử thứ 1/)
    expect(() => parseAsinAllowlist(["B00ABC123"])).toThrow(/10 chữ hoặc số/)
    expect(() => parseAsinAllowlist(["B00ABC-234"])).toThrow(/10 chữ hoặc số/)
  })

  it("reads reviewer allowlists and rejects malformed ones", () => {
    expect([...parseReviewerAllowlist([" A2SUAM1J3GNN3B ", "A1"])]).toEqual([
      "A2SUAM1J3GNN3B",
      "A1",
    ])
    expect(() => parseReviewerAllowlist("A1")).toThrow(/mảng JSON/)
    expect(() => parseReviewerAllowlist([])).toThrow(/không có phần tử/)
    expect(() => parseReviewerAllowlist([null])).toThrow(/phần tử thứ 1/)
    expect(() => parseReviewerAllowlist(["A 1"])).toThrow(/không hợp lệ/)
  })

  it("selects products by allowlist instead of the Furniture branch", () => {
    const decor = {
      asin: "b00decor01",
      category: ["Home & Kitchen", "Home Décor"],
    }
    const chair = {
      asin: "B00CHAIR01",
      category: ["Home & Kitchen", "Furniture"],
    }
    expect(inProductScope(decor, undefined)).toBe(false)
    expect(inProductScope(chair, undefined)).toBe(true)
    const allowlist = new Set(["B00DECOR01"])
    expect(inProductScope(decor, allowlist)).toBe(true)
    expect(inProductScope(chair, allowlist)).toBe(false)
  })

  it("filters reviewers and lifts the per-product quota only with an allowlist", () => {
    const reviewers = new Set(["A1"])
    expect(reviewerInScope("A1", reviewers)).toBe(true)
    expect(reviewerInScope("A2", reviewers)).toBe(false)
    expect(reviewerInScope("A2", undefined)).toBe(true)
    expect(effectiveReviewQuota(50, reviewers)).toBeUndefined()
    expect(effectiveReviewQuota(50, undefined)).toBe(50)
    expect(effectiveReviewQuota(undefined, undefined)).toBeUndefined()
  })

  it("maps non-furniture Amazon paths to two-level platform categories", () => {
    const map = {
      "Home & Kitchen": ["Phòng khách", "Bàn góc"],
      Furniture: ["Phòng khách", "Bàn góc"],
      "Coffee Tables": ["Phòng khách", "Bàn trà"],
      "Wall Art": ["Trang trí", "Tranh treo tường"],
      Bedding: ["Phòng ngủ", "Chăn ga gối"],
    }
    const segments = (record: Record<string, unknown>) =>
      resolveCategoryPath(categorySegments(record), map)
    // Nội thất giữ cách cũ, kể cả cấp gốc làm dự phòng.
    expect(
      segments({ category: ["Home & Kitchen", "Furniture", "Coffee Tables"] })
    ).toEqual(["Phòng khách", "Bàn trà"])
    expect(
      segments({ category: ["Home & Kitchen", "Furniture", "Hall Trees"] })
    ).toEqual(["Phòng khách", "Bàn góc"])
    expect(resolveCategoryPath(["Furniture", "Odd"], {})).toEqual([
      "Chưa phân loại Amazon",
    ])
    // Ngoài nội thất: không rơi về "Bàn góc" của cấp gốc Home & Kitchen.
    expect(
      segments({
        category: [
          "Home & Kitchen",
          "Home D&eacute;cor",
          "Wall Art",
          "Posters & Prints",
        ],
      })
    ).toEqual(["Trang trí", "Tranh treo tường"])
    expect(
      segments({
        category: ["Home & Kitchen", "Bedding", "Duvet Covers & Sets"],
      })
    ).toEqual(["Phòng ngủ", "Chăn ga gối"])
    expect(
      segments({
        category: ["Home & Kitchen", "Storage & Organization", "Hooks"],
      })
    ).toEqual(["Khác", "Hooks"])
    expect(segments({ category: ["Home & Kitchen"] })).toEqual([
      "Khác",
      "Chưa phân loại",
    ])
    expect(resolveCategoryPath(["Decor", "x".repeat(150)], {})[1]).toHaveLength(
      100
    )
    expect(resolveCategoryPath(["Decor", "constructor"], {})).toEqual([
      "Khác",
      "constructor",
    ])
  })

  it("maps the sampled decor, bedding and storage categories in the shipped map", () => {
    const map = JSON.parse(
      readFileSync(
        fileURLToPath(
          new URL("../scripts/amazon-category-map.json", import.meta.url)
        ),
        "utf8"
      )
    ) as Record<string, string[]>
    for (const path of Object.values(map)) {
      expect(path).toHaveLength(2)
      for (const name of path) expect(name.length).toBeLessThanOrEqual(100)
    }
    expect(
      resolveCategoryPath(["Home & Kitchen", "Home Décor", "Wall Art"], map)
    ).toEqual(["Trang trí", "Tranh treo tường"])
    const resolve = (...segments: string[]) =>
      resolveCategoryPath(["Home & Kitchen", ...segments], map)
    expect(resolve("Bedding", "Comforters & Sets", "Comforter Sets")).toEqual([
      "Chăn ga gối",
      "Chăn & bộ chăn",
    ])
    expect(
      resolve("Storage & Organization", "Racks, Shelves & Drawers")
    ).toEqual(["Lưu trữ & sắp xếp", "Kệ & giá"])
    expect(
      resolve("Storage & Organization", "Home Storage Hooks", "Key Hooks")
    ).toEqual(["Lưu trữ & sắp xếp", "Móc treo"])
    expect(
      resolve(
        "Kitchen & Dining",
        "Storage & Organization",
        "Food Storage",
        "Bread Boxes"
      )
    ).toEqual(["Lưu trữ nhà bếp", "Hộp & lọ đựng thực phẩm"])
    // Cấp cuối là đoạn mô tả rác: lùi về cấp danh mục gần nhất.
    expect(
      resolve(
        "Kitchen & Dining",
        "Storage & Organization",
        "Travel & To-Go Food Containers",
        "Lunch Bags",
        "Polyester"
      )
    ).toEqual(["Lưu trữ nhà bếp", "Hộp cơm & túi giữ nhiệt"])
    expect(
      resolve("Furniture", "Bedroom Furniture", "Mattresses & Box Springs")
    ).toEqual(["Phòng ngủ", "Nệm"])
  })

  it("prefers full Amazon path keys over same-named segments", () => {
    const map = JSON.parse(
      readFileSync(
        fileURLToPath(
          new URL("../scripts/amazon-category-map.json", import.meta.url)
        ),
        "utf8"
      )
    ) as Record<string, string[]>
    const resolve = (...segments: string[]) =>
      resolveCategoryPath(["Home & Kitchen", ...segments], map)
    // "Storage & Organization" trong nhánh bếp khác nhánh lưu trữ chung.
    expect(resolve("Kitchen & Dining", "Storage & Organization")).toEqual([
      "Lưu trữ nhà bếp",
      "Phụ kiện sắp xếp bếp",
    ])
    expect(resolve("Storage & Organization")).toEqual([
      "Lưu trữ & sắp xếp",
      "Dụng cụ sắp xếp",
    ])
    // "Chairs" của phòng ăn khác ghế phòng khách.
    expect(
      resolve("Furniture", "Kitchen & Dining Room Furniture", "Chairs")
    ).toEqual(["Phòng ăn", "Ghế ăn"])
    expect(resolve("Furniture", "Living Room Furniture", "Chairs")).toEqual([
      "Phòng khách",
      "Ghế thư giãn",
    ])
    // Chăn ga và bàn ghế trẻ em không lẫn vào nhóm người lớn.
    expect(
      resolve("Bedding", "Kids' Bedding", "Comforters & Sets", "Comforter Sets")
    ).toEqual(["Phòng trẻ em", "Chăn ga gối trẻ em"])
    expect(
      resolve("Furniture", "Kids' Furniture", "Tables & Chairs", "Tables")
    ).toEqual(["Phòng trẻ em", "Bàn ghế trẻ em"])
    // Khóa đường dẫn chỉ khớp đúng nhánh, không khớp theo tên cấp.
    expect(
      resolveCategoryPath(["Decor", "Pumps"], {
        "Bedding > Air Mattresses & Accessories > Pumps": ["Phòng ngủ", "Nệm"],
      })
    ).toEqual(["Khác", "Pumps"])
  })

  it("keeps existing products out and fills free seed store capacity first", () => {
    const items = [
      { asin: "B3", brand: "Beta" },
      { asin: "B1", brand: "Alpha" },
      { asin: "B2", brand: "Alpha" },
      { asin: "B4", brand: "Gamma" },
    ]
    // Cửa hàng 0 đầy, cửa hàng 1 còn 1 chỗ, cửa hàng 2 còn 2 chỗ.
    const result = assignNewSeedStores(items, [3, 2, 1], 3)
    expect(
      result.items.map(({ item, storeIndex }) => [item.asin, storeIndex])
    ).toEqual([
      ["B1", 1],
      ["B2", 2],
      ["B3", 2],
      ["B4", 3],
    ])
    expect(result.storeCount).toBe(4)
    // Không có sản phẩm mới thì giữ nguyên số cửa hàng hiện có.
    expect(assignNewSeedStores([], [3, 1], 3)).toEqual({
      storeCount: 2,
      items: [],
    })
    // Database chưa có cửa hàng seed thì giống assignSeedStores.
    expect(assignNewSeedStores(items, [], 2)).toEqual(
      assignSeedStores(items, 2)
    )
    // Cửa hàng đã vượt kích thước (đổi AMAZON_SEED_STORE_SIZE) không nhận thêm.
    expect(
      assignNewSeedStores([{ asin: "B9", brand: "" }], [5, 0], 3).items[0]
        ?.storeIndex
    ).toBe(1)
    expect(() => assignNewSeedStores(items, [-1], 3)).toThrow()
    expect(() => assignNewSeedStores(items, [], 0)).toThrow()
  })

  it("reads seed store indexes from shop codes", () => {
    expect(seedStoreIndex("SEED001")).toBe(0)
    expect(seedStoreIndex("SEED1000")).toBe(999)
    expect(seedStoreIndex("SEED000")).toBeUndefined()
    expect(seedStoreIndex("DEMOSHOP")).toBeUndefined()
    expect(seedStoreIndex(null)).toBeUndefined()
  })

  it("derives stable 56-bit ids", () => {
    expect(stableId("amazon-import-staff-v1")).toBe(
      stableId("amazon-import-staff-v1")
    )
    expect(stableId("a")).not.toBe(stableId("b"))
    expect(stableId("a") < 2n ** 56n).toBe(true)
  })

  it("reads Vietnamese title overrides by ASIN", () => {
    const titles = parseTitleOverrides({ B001: "  Ghế sofa vải 3 chỗ  " })
    expect(titles.get("B001")).toBe("Ghế sofa vải 3 chỗ")
  })

  it("rejects malformed Vietnamese title files", () => {
    expect(() => parseTitleOverrides([])).toThrow()
    expect(() => parseTitleOverrides({ B001: "" })).toThrow()
    expect(() => parseTitleOverrides({ B001: 3 })).toThrow()
    expect(() => parseTitleOverrides({ B001: "x".repeat(201) })).toThrow()
  })

  it("reads room > type category overrides by ASIN", () => {
    const paths = parseCategoryOverrides({ B001: "Phòng khách > Bàn trà" })
    expect(paths.get("B001")).toEqual(["Phòng khách", "Bàn trà"])
  })

  it("rejects category overrides that are not exactly room > type", () => {
    expect(() => parseCategoryOverrides({ B001: "Bàn trà" })).toThrow()
    expect(() => parseCategoryOverrides({ B001: "A > B > C" })).toThrow()
    expect(() => parseCategoryOverrides({ B001: "Phòng khách > " })).toThrow()
    expect(() => parseCategoryOverrides(null)).toThrow()
  })

  it("converts US units in text to metric", () => {
    expect(toMetricText("Chân đế loa 24 inch")).toBe("Chân đế loa 61 cm")
    expect(toMetricText("Bình phong 71 x 70 inch")).toBe(
      "Bình phong 180 x 178 cm"
    )
    expect(toMetricText("Xe đẩy 32,5 inch")).toBe("Xe đẩy 83 cm")
    expect(toMetricText("Bàn đứng 35-49 inch")).toBe("Bàn đứng 89-124 cm")
    expect(toMetricText("Kệ 34-1/2 inch, dày 1/2 inch")).toBe(
      "Kệ 88 cm, dày 1,3 cm"
    )
    expect(toMetricText('TV up to 60" wide')).toBe("TV up to 152 cm wide")
    expect(toMetricText("Bàn gấp 4 feet, cao 7 ft")).toBe(
      "Bàn gấp 1,2 m, cao 2,1 m"
    )
    expect(toMetricText("holds 50 lbs and 12 oz; rated 1,000 pounds")).toBe(
      "holds 23 kg and 340 g; rated 454 kg"
    )
    expect(toMetricText("Giường cỡ Queen")).toBe("Giường cỡ Queen")
  })

  it("reads dimensions and weight from the Amazon spec table", () => {
    const measurements = productMeasurements({
      tech1:
        "<tr><th class=x> Item Weight </th><td> 18.74 pounds </td></tr>" +
        "<tr><th>Product Dimensions</th><td>21.6 x 21.6 x 36.6 inches</td></tr>",
    })
    expect(measurementSpecs(measurements)).toEqual([
      { name: "Kích thước", value: "55 x 55 x 93 cm" },
      { name: "Khối lượng", value: "8,5 kg" },
    ])
    expect(packageFromMeasurements(measurements)).toEqual({
      khoiLuong: 8500,
      chieuDai: 93,
      chieuRong: 55,
      chieuCao: 55,
    })
    expect(
      productMeasurements({
        details: {
          "Product Dimensions:": "19.8 x 15.7 x 25.7 inches ; 22 pounds",
        },
      }).weightKg
    ).toBeCloseTo(9.98, 2)
    expect(
      productMeasurements({
        tech1:
          "<tr><th>Assembled Width</th><td>55 centimeters</td></tr>" +
          "<tr><th>Assembled Height</th><td>93 centimeters</td></tr>" +
          "<tr><th>Assembled Length</th><td>55 centimeters</td></tr>",
      }).dimensionsCm
    ).toEqual([55, 55, 93])
  })

  it("keeps real package sizes within the DB bounds and skips missing ones", () => {
    expect(
      packageFromMeasurements({ dimensionsCm: [250, 90, 80], weightKg: 70 })
    ).toEqual({ khoiLuong: 70000, chieuDai: 250, chieuRong: 90, chieuCao: 80 })
    expect(
      packageFromMeasurements({ dimensionsCm: [1200, 90, 0.2], weightKg: 2000 })
    ).toEqual({
      khoiLuong: 1_000_000,
      chieuDai: 1000,
      chieuRong: 90,
      chieuCao: 1,
    })
    expect(packageFromMeasurements({ dimensionsCm: [50, 50, 50] })).toBe(
      undefined
    )
    expect(packageFromMeasurements({ weightKg: 5 })).toBe(undefined)
    expect(measurementSpecs({})).toEqual([])
  })
})
