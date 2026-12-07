"use client"

import { ChevronDown } from "lucide-react"
import { Select as SelectPrimitive } from "radix-ui"
import { useState, type ReactNode, type Ref } from "react"

import { anhaMenuItemClass, anhaMenuPanelClass } from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"

// Radix Select không cho giá trị rỗng, trong khi các bộ lọc dùng "" cho "Tất
// cả"; đổi qua lại bằng một giá trị thay thế nội bộ.
const EMPTY = "__anha_empty__"
const toItem = (value: string) => (value === "" ? EMPTY : value)
const fromItem = (value: string) => (value === EMPTY ? "" : value)

export interface AnhaSelectOption {
  value: string
  label: ReactNode
  disabled?: boolean
}

export interface AnhaSelectProps {
  options: readonly AnhaSelectOption[]
  /** Chế độ có kiểm soát. */
  value?: string
  /** Chế độ không kiểm soát (form gửi bằng `name`). */
  defaultValue?: string
  onValueChange?: (value: string) => void
  /** Mở sẵn danh sách khi hiển thị (ô đổi tại chỗ). */
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  /** Có `name` thì kèm input ẩn để form gửi đi như `<select>`. */
  name?: string
  id?: string
  /** Ref tới nút kích hoạt (để focus, vd. react-hook-form `field.ref`). */
  ref?: Ref<HTMLButtonElement>

  placeholder?: ReactNode
  disabled?: boolean
  className?: string
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

const triggerClass =
  "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-[#d8ccbe] bg-white px-3 text-left text-sm text-[#252821] outline-none transition-colors hover:border-[#247456] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-[#b42318] data-[placeholder]:text-[#9a948c] data-[state=open]:border-[#247456]"

/**
 * Ô chọn dùng chung thay cho `<select>` gốc, để danh sách xổ xuống theo mẫu
 * Figma (hover xanh) thay vì giao diện mặc định của trình duyệt.
 */
export function AnhaSelect({
  options,
  value,
  defaultValue = "",
  onValueChange,
  defaultOpen,
  onOpenChange,
  name,
  id,
  ref,
  placeholder,
  disabled,
  className,
  ...aria
}: AnhaSelectProps) {
  const [inner, setInner] = useState(defaultValue)
  const current = value ?? inner
  const selected = options.find((option) => option.value === current)

  return (
    <SelectPrimitive.Root
      value={selected ? toItem(current) : ""}
      disabled={disabled}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      onValueChange={(next) => {
        // Radix tự phát "" khi giá trị hiện tại chưa có trong danh sách (vd.
        // lựa chọn còn đang tải); mọi lựa chọn thật đều khác rỗng (kể cả
        // "Tất cả" là EMPTY), nên bỏ qua để không xóa giá trị đang chọn.
        if (next === "") return
        const real = fromItem(next)
        if (value === undefined) setInner(real)
        onValueChange?.(real)
      }}
    >
      <SelectPrimitive.Trigger
        ref={ref}
        id={id}
        className={cn(triggerClass, className)}
        {...aria}
      >
        <span className="min-w-0 truncate">
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-[#6b6863]" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className={cn(
            anhaMenuPanelClass,
            "z-50 max-h-[min(360px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden"
          )}
        >
          <SelectPrimitive.Viewport className="grid gap-0.5">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={toItem(option.value)}
                disabled={option.disabled}
                className={cn(
                  anhaMenuItemClass,
                  "data-[state=checked]:bg-[#e4efe7] data-[state=checked]:font-semibold data-[state=checked]:text-[#246247]"
                )}
              >
                <SelectPrimitive.ItemText>
                  {option.label}
                </SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
      {name && <input type="hidden" name={name} value={current} />}
    </SelectPrimitive.Root>
  )
}
