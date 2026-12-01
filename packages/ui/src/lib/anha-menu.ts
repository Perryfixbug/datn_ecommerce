// Mẫu dropdown chung của Anhà theo component Figma "Menu thả xuống · Danh mục
// sản phẩm" (section Chung): khung nền #fcfaf7, viền #ddd5cb, bo 10, đệm 8,
// bóng 0 6 16 rgba(28,38,31,.15); mục cao 44, bo 6, chữ 14 #252e28; mục đang
// chọn hoặc đang rê chuột/focus nền #e4efe7, chữ xanh #246247.
// Dùng cho mọi menu tự dựng (danh mục, tài khoản, gợi ý tìm kiếm…) và cho
// `AnhaSelect`, để storefront, seller và admin hiển thị giống nhau.

/** Khung danh sách thả xuống. */
export const anhaMenuPanelClass =
  "rounded-[10px] border border-[#ddd5cb] bg-[#fcfaf7] p-2 text-sm text-[#252e28] shadow-[0_6px_16px_rgba(28,38,31,0.15)]"

/** Một mục trong danh sách; hover, focus và `data-highlighted` đều tô xanh. */
export const anhaMenuItemClass =
  "flex min-h-11 w-full cursor-pointer items-center rounded-md px-3.5 py-2 text-left text-sm text-[#252e28] outline-none transition-colors select-none hover:bg-[#e4efe7] hover:text-[#246247] focus-visible:bg-[#e4efe7] focus-visible:text-[#246247] data-[highlighted]:bg-[#e4efe7] data-[highlighted]:text-[#246247] data-[disabled]:pointer-events-none data-[disabled]:opacity-50"

/** Mục đang được chọn / trang hiện tại. */
export const anhaMenuItemActiveClass =
  "bg-[#e4efe7] font-semibold text-[#246247]"
