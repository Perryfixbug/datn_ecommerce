import {
  brandKey,
  brandName,
  cleanText,
  imageUrls,
  parseUsdPrice,
  reviewerName,
  reviewText,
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
})
