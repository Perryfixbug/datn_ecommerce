import { anhaMenuItemClass } from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"

// Mục của DropdownMenu (Radix) theo mẫu Figma: ghi đè màu focus mặc định
// (`focus:bg-accent`) bằng nền xanh nhạt và chữ xanh.
export const adminMenuItemClass = cn(
  anhaMenuItemClass,
  "gap-2 focus:bg-[#e4efe7] focus:text-[#246247] not-data-[variant=destructive]:focus:**:text-[#246247]"
)

/** Đường phân cách trong khung menu. */
export const adminMenuSeparatorClass = "-mx-2 my-1.5 bg-[#ddd5cb]"
