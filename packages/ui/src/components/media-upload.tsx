"use client"

import { ArrowDown, ArrowUp, ImageUp, Trash2, X } from "lucide-react"
import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react"

import {
  DEFAULT_ACCEPT,
  DEFAULT_MAX_BYTES,
  describeAccept,
  formatBytes,
  mapUploadError,
  MediaUploadError,
  sendUpload,
  validateFile,
  type MediaKind,
  type MediaUploadErrorCode,
  type UploadSignature,
} from "@shared/ui/lib/media-upload"
import { cn } from "@shared/ui/lib/utils"

export type { MediaKind, UploadSignature } from "@shared/ui/lib/media-upload"

/**
 * Chuỗi hiển thị của component. `packages/ui` không phụ thuộc next-intl nên
 * mặc định là tiếng Việt; app truyền bản dịch qua prop `messages` khi cần.
 * Chỗ giữ chỗ: `{max}`, `{formats}`, `{percent}`, `{index}`, `{count}`.
 */
export interface MediaUploadMessages {
  choose: string
  replace: string
  remove: string
  cancel: string
  dropHint: string
  limits: string
  uploading: string
  uploaded: string
  progressLabel: string
  previewAlt: string
  moveUp: string
  moveDown: string
  removeItem: string
  count: string
  limitReached: string
  errorType: string
  errorSize: string
  errorUnavailable: string
  errorSignature: string
  errorNetwork: string
  errorUpload: string
}

export const defaultMediaUploadMessages: MediaUploadMessages = {
  choose: "Chọn tệp",
  replace: "Thay tệp",
  remove: "Xóa",
  cancel: "Hủy",
  dropHint: "hoặc kéo thả tệp vào đây",
  limits: "{formats} · tối đa {max}",
  uploading: "Đang tải lên… {percent}%",
  uploaded: "Đã tải lên.",
  progressLabel: "Tiến trình tải lên",
  previewAlt: "Xem trước tệp {index}",
  moveUp: "Đưa tệp {index} lên",
  moveDown: "Đưa tệp {index} xuống",
  removeItem: "Xóa tệp {index}",
  count: "{count}/{max} tệp",
  limitReached: "Đã đạt tối đa {max} tệp.",
  errorType: "Định dạng tệp không được hỗ trợ ({formats}).",
  errorSize: "Tệp vượt quá dung lượng cho phép ({max}).",
  errorUnavailable:
    "Chức năng tải tệp chưa được cấu hình. Vui lòng thử lại sau.",
  errorSignature: "Không thể chuẩn bị tải tệp. Vui lòng thử lại.",
  errorNetwork: "Lỗi mạng khi tải tệp. Vui lòng kiểm tra kết nối và thử lại.",
  errorUpload: "Tải tệp thất bại.",
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  )
}

interface CommonProps {
  /** Mục đích tải lên gửi cho API ký (vd. `product-image`, `evidence`). */
  purpose: string
  /** Gọi endpoint xin chữ ký của app; lỗi 503/`UPLOAD_UNAVAILABLE` được nhận diện. */
  requestSignature: (purpose: string) => Promise<UploadSignature>
  /** Chuỗi `accept` của input; mặc định theo `kind`. */
  accept?: string
  /** Giới hạn dung lượng phía client; mặc định ảnh 5MB, video 50MB. */
  maxBytes?: number
  kind?: MediaKind
  label: ReactNode
  /** Ẩn nhãn khi form đã có `FormLabel` riêng (vẫn giữ cho trình đọc màn hình). */
  hideLabel?: boolean
  hint?: ReactNode
  disabled?: boolean
  /** Gắn vào nút chọn tệp để `<label htmlFor>` của form trỏ tới. */
  id?: string
  className?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
  messages?: Partial<MediaUploadMessages>
}

export interface MediaUploadProps extends CommonProps {
  value: string | null
  onChange: (value: string | null) => void
  /** Bố cục gọn cho ô hẹp (vd. cột ảnh trong bảng): ảnh nhỏ, nút xếp dọc. */
  compact?: boolean
}

export interface MediaUploadListProps extends CommonProps {
  value: string[]
  onChange: (value: string[]) => void
  /** Số tệp tối đa. */
  max: number
}

type UploadStatus =
  | { state: "idle" }
  | { state: "uploading"; percent: number }
  | { state: "done" }
  | { state: "error"; message: string }

function errorMessage(
  error: MediaUploadError,
  messages: MediaUploadMessages,
  values: { formats: string; max: string }
): string {
  const byCode: Record<Exclude<MediaUploadErrorCode, "aborted">, string> = {
    type: fill(messages.errorType, values),
    size: fill(messages.errorSize, values),
    unavailable: messages.errorUnavailable,
    signature: messages.errorSignature,
    network: messages.errorNetwork,
    upload: error.detail
      ? `${messages.errorUpload} ${error.detail}`
      : messages.errorUpload,
  }
  return error.code === "aborted" ? "" : byCode[error.code]
}

/**
 * Trạng thái tải lên dùng chung: kiểm tra tệp → xin chữ ký → gửi Cloudinary,
 * hủy XHR đang chạy khi component bị gỡ.
 */
function useUploader(props: CommonProps) {
  const kind = props.kind ?? "image"
  const accept = props.accept ?? DEFAULT_ACCEPT[kind]
  const maxBytes = props.maxBytes ?? DEFAULT_MAX_BYTES[kind]
  const messages = { ...defaultMediaUploadMessages, ...props.messages }
  const values = { formats: describeAccept(accept), max: formatBytes(maxBytes) }
  const [status, setStatus] = useState<UploadStatus>({ state: "idle" })
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  async function upload(file: File): Promise<string | null> {
    const invalid = validateFile(file, { accept, maxBytes })
    if (invalid) {
      setStatus({
        state: "error",
        message: errorMessage(new MediaUploadError(invalid), messages, values),
      })
      return null
    }

    const controller = new AbortController()
    controllerRef.current = controller
    setStatus({ state: "uploading", percent: 0 })
    try {
      const signature = await props.requestSignature(props.purpose)
      if (controller.signal.aborted) throw new MediaUploadError("aborted")
      if (signature.maxBytes > 0 && file.size > signature.maxBytes) {
        throw new MediaUploadError("size")
      }
      const url = await sendUpload(file, signature, {
        signal: controller.signal,
        onProgress: (percent) => {
          if (!controller.signal.aborted) {
            setStatus({ state: "uploading", percent })
          }
        },
      })
      setStatus({ state: "done" })
      return url
    } catch (error) {
      const mapped = mapUploadError(error)
      if (mapped.code === "aborted") {
        if (controllerRef.current === controller) setStatus({ state: "idle" })
      } else {
        setStatus({
          state: "error",
          message: errorMessage(mapped, messages, values),
        })
      }
      return null
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }

  return {
    kind,
    accept,
    messages,
    limitsText: fill(messages.limits, values),
    status,
    busy: status.state === "uploading",
    upload,
    cancel: () => controllerRef.current?.abort(),
    reset: () => setStatus({ state: "idle" }),
  }
}

type Uploader = ReturnType<typeof useUploader>

const panelClass =
  "rounded-[10px] border border-dashed border-[#ddd5cb] bg-[#fcfaf7] p-4 text-sm text-[#252e28] transition-colors"

const primaryButtonClass =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#247456] px-3 text-sm font-medium text-white outline-none transition-colors hover:bg-[#1d5f46] focus-visible:ring-2 focus-visible:ring-[#247456]/40 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:ring-2 aria-invalid:ring-[#b42318]/40"

const secondaryButtonClass =
  "inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[#ddd5cb] bg-white px-2.5 text-xs font-medium text-[#252e28] outline-none transition-colors hover:border-[#247456] hover:bg-[#e4efe7] hover:text-[#246247] focus-visible:border-[#247456] focus-visible:ring-2 focus-visible:ring-[#247456]/20 disabled:cursor-not-allowed disabled:opacity-50"

function Preview({
  url,
  kind,
  alt,
}: {
  url: string
  kind: MediaKind
  alt: string
}) {
  if (kind === "video") {
    return (
      <video
        src={url}
        controls
        preload="metadata"
        aria-label={alt}
        className="aspect-video w-full rounded-md bg-black object-contain"
      />
    )
  }
  return (
    // URL ngoài bất kỳ (Cloudinary, dữ liệu seed) nên dùng <img>, không qua next/image.
    <img
      src={url}
      alt={alt}
      loading="lazy"
      className="aspect-square w-full rounded-md bg-white object-cover"
    />
  )
}

interface DropzoneProps {
  uploader: Uploader
  /** Nhận tệp hợp lệ người dùng chọn/thả (đã lọc số lượng phía gọi). */
  onFiles: (files: File[]) => void
  multiple?: boolean
  buttonLabel: string
  disabled?: boolean
  id?: string
  describedBy: string
  ariaInvalid?: boolean
  inputLabel: string
  /** Chỉ hiện nút nhỏ, không có biểu tượng và gợi ý kéo thả. */
  compact?: boolean
}

function Dropzone({
  uploader,
  onFiles,
  multiple,
  buttonLabel,
  disabled,
  id,
  describedBy,
  ariaInvalid,
  inputLabel,
  compact,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const blocked = disabled || uploader.busy

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (blocked) return
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) onFiles(files)
  }

  return (
    <div
      className={cn(
        compact
          ? "rounded-md"
          : cn(panelClass, "flex flex-col items-center gap-2 text-center"),
        dragging && "border-[#247456] bg-[#e4efe7]",
        blocked && "opacity-80"
      )}
      onDragOver={(event) => {
        event.preventDefault()
        if (!blocked) setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {compact ? null : (
        <ImageUp aria-hidden className="size-6 text-[#247456]" />
      )}
      <button
        type="button"
        id={id}
        className={compact ? secondaryButtonClass : primaryButtonClass}
        disabled={blocked}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={describedBy}
        onClick={() => inputRef.current?.click()}
      >
        {buttonLabel}
      </button>
      {compact ? null : (
        <span className="text-xs text-[#6b6259]">
          {uploader.messages.dropHint}
        </span>
      )}
      <input
        ref={inputRef}
        type="file"
        hidden
        tabIndex={-1}
        aria-label={inputLabel}
        accept={uploader.accept}
        multiple={multiple}
        disabled={blocked}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          // Cho phép chọn lại cùng tệp sau khi xóa/lỗi.
          event.target.value = ""
          if (files.length > 0) onFiles(files)
        }}
      />
    </div>
  )
}

function StatusLine({ uploader, id }: { uploader: Uploader; id: string }) {
  const { status, messages } = uploader
  return (
    <div id={id} className="space-y-1.5">
      <p aria-live="polite" className="text-xs text-[#6b6259]">
        {status.state === "uploading"
          ? fill(messages.uploading, { percent: status.percent })
          : status.state === "done"
            ? messages.uploaded
            : ""}
      </p>
      {status.state === "uploading" ? (
        <div className="flex items-center gap-2">
          <div
            role="progressbar"
            aria-label={messages.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={status.percent}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ece5dc]"
          >
            <div
              className="h-full rounded-full bg-[#247456] transition-[width]"
              style={{ width: `${status.percent}%` }}
            />
          </div>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={uploader.cancel}
          >
            <X aria-hidden className="size-3.5" />
            {messages.cancel}
          </button>
        </div>
      ) : null}
      {status.state === "error" ? (
        <p role="alert" className="text-xs font-medium text-[#b42318]">
          {status.message}
        </p>
      ) : null}
    </div>
  )
}

function FieldShell({
  label,
  labelId,
  hideLabel,
  hint,
  hintId,
  limitsText,
  className,
  children,
}: {
  label: ReactNode
  labelId: string
  hideLabel?: boolean
  hint?: ReactNode
  hintId: string
  limitsText: string
  className?: string
  children: ReactNode
}) {
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn("space-y-2", className)}
    >
      <span
        id={labelId}
        className={cn(
          "block text-sm font-medium text-[#252e28]",
          hideLabel && "sr-only"
        )}
      >
        {label}
      </span>
      {children}
      <p id={hintId} className="text-xs text-[#6b6259]">
        {hint ? <>{hint} · </> : null}
        {limitsText}
      </p>
    </div>
  )
}

function joinIds(...ids: (string | undefined)[]) {
  return ids.filter(Boolean).join(" ")
}

/** Tải một ảnh/video lên Cloudinary; giá trị là URL hoặc `null`. */
export function MediaUpload({
  value,
  onChange,
  compact,
  ...props
}: MediaUploadProps) {
  const uploader = useUploader(props)
  const baseId = useId()
  const labelId = `${baseId}-label`
  const hintId = `${baseId}-hint`
  const statusId = `${baseId}-status`
  const describedBy = joinIds(hintId, statusId, props["aria-describedby"])
  const inputLabel =
    typeof props.label === "string" ? props.label : uploader.messages.choose

  async function handleFiles(files: File[]) {
    const [file] = files
    if (!file) return
    const url = await uploader.upload(file)
    if (url) onChange(url)
  }

  return (
    <FieldShell
      label={props.label}
      labelId={labelId}
      hideLabel={props.hideLabel}
      hint={props.hint}
      hintId={hintId}
      limitsText={uploader.limitsText}
      className={props.className}
    >
      {value && compact ? (
        <div
          className={cn(panelClass, "flex items-center gap-3 border-solid p-2")}
        >
          <div className="size-16 shrink-0">
            <Preview
              url={value}
              kind={uploader.kind}
              alt={fill(uploader.messages.previewAlt, { index: 1 })}
            />
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <Dropzone
              uploader={uploader}
              onFiles={handleFiles}
              buttonLabel={uploader.messages.replace}
              disabled={props.disabled}
              id={props.id}
              describedBy={describedBy}
              ariaInvalid={props["aria-invalid"]}
              inputLabel={inputLabel}
              compact
            />
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={props.disabled || uploader.busy}
              onClick={() => {
                uploader.reset()
                onChange(null)
              }}
            >
              <Trash2 aria-hidden className="size-3.5" />
              {uploader.messages.remove}
            </button>
          </div>
        </div>
      ) : value ? (
        <div
          className={cn(
            panelClass,
            "flex flex-col gap-3 border-solid sm:flex-row sm:items-start"
          )}
        >
          <div className="w-full max-w-48 shrink-0">
            <Preview
              url={value}
              kind={uploader.kind}
              alt={fill(uploader.messages.previewAlt, { index: 1 })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Dropzone
              uploader={uploader}
              onFiles={handleFiles}
              buttonLabel={uploader.messages.replace}
              disabled={props.disabled}
              id={props.id}
              describedBy={describedBy}
              ariaInvalid={props["aria-invalid"]}
              inputLabel={inputLabel}
            />
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={props.disabled || uploader.busy}
              onClick={() => {
                uploader.reset()
                onChange(null)
              }}
            >
              <Trash2 aria-hidden className="size-3.5" />
              {uploader.messages.remove}
            </button>
          </div>
        </div>
      ) : (
        <Dropzone
          uploader={uploader}
          onFiles={handleFiles}
          buttonLabel={uploader.messages.choose}
          disabled={props.disabled}
          id={props.id}
          describedBy={describedBy}
          ariaInvalid={props["aria-invalid"]}
          inputLabel={inputLabel}
        />
      )}
      <StatusLine uploader={uploader} id={statusId} />
    </FieldShell>
  )
}

/** Tải nhiều ảnh/video (tối đa `max`), có sắp xếp lên/xuống và xóa. */
export function MediaUploadList({
  value,
  onChange,
  max,
  ...props
}: MediaUploadListProps) {
  const uploader = useUploader(props)
  const baseId = useId()
  const labelId = `${baseId}-label`
  const hintId = `${baseId}-hint`
  const statusId = `${baseId}-status`
  const countId = `${baseId}-count`
  const describedBy = joinIds(
    hintId,
    countId,
    statusId,
    props["aria-describedby"]
  )
  const inputLabel =
    typeof props.label === "string" ? props.label : uploader.messages.choose
  const { messages } = uploader
  // Giá trị mới nhất, để nhiều tệp tải tuần tự không ghi đè lẫn nhau.
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  const full = value.length >= max

  async function handleFiles(files: File[]) {
    const slots = Math.max(0, max - latest.current.length)
    for (const file of files.slice(0, slots)) {
      const url = await uploader.upload(file)
      if (!url) return
      const next = [...latest.current, url].slice(0, max)
      latest.current = next
      onChange(next)
    }
  }

  function move(index: number, offset: number) {
    const target = index + offset
    if (target < 0 || target >= value.length) return
    const next = [...value]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item!)
    onChange(next)
  }

  return (
    <FieldShell
      label={props.label}
      labelId={labelId}
      hideLabel={props.hideLabel}
      hint={props.hint}
      hintId={hintId}
      limitsText={uploader.limitsText}
      className={props.className}
    >
      {value.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {value.map((url, index) => {
            const position = { index: index + 1 }
            const locked = props.disabled || uploader.busy
            return (
              <li
                key={`${url}-${index}`}
                className="flex flex-col gap-2 rounded-[10px] border border-[#ddd5cb] bg-[#fcfaf7] p-2"
              >
                <Preview
                  url={url}
                  kind={uploader.kind}
                  alt={fill(messages.previewAlt, position)}
                />
                <div className="flex justify-between gap-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      aria-label={fill(messages.moveUp, position)}
                      disabled={locked || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp aria-hidden className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      aria-label={fill(messages.moveDown, position)}
                      disabled={locked || index === value.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown aria-hidden className="size-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    aria-label={fill(messages.removeItem, position)}
                    disabled={locked}
                    onClick={() => {
                      uploader.reset()
                      onChange(value.filter((_, i) => i !== index))
                    }}
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
      {full ? (
        <p className="text-xs text-[#6b6259]">
          {fill(messages.limitReached, { max })}
        </p>
      ) : (
        <Dropzone
          uploader={uploader}
          onFiles={handleFiles}
          multiple={max - value.length > 1}
          buttonLabel={messages.choose}
          disabled={props.disabled}
          id={props.id}
          describedBy={describedBy}
          ariaInvalid={props["aria-invalid"]}
          inputLabel={inputLabel}
        />
      )}
      <p id={countId} className="text-xs text-[#6b6259]">
        {fill(messages.count, { count: value.length, max })}
      </p>
      <StatusLine uploader={uploader} id={statusId} />
    </FieldShell>
  )
}
