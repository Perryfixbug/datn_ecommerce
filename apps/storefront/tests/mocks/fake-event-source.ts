import { act } from "@testing-library/react"

/**
 * EventSource giả cho test luồng SSE bình luận livestream: jsdom không có EventSource.
 * Test đẩy sự kiện bằng `emit` và kiểm tra URL/đóng kết nối qua `instances`.
 */
export class FakeEventSource {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static instances: FakeEventSource[] = []

  readyState = FakeEventSource.CONNECTING
  private readonly listeners = new Map<string, Set<(event: Event) => void>>()

  constructor(
    readonly url: string,
    readonly init?: EventSourceInit
  ) {
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (event: Event) => void) {
    const set = this.listeners.get(type) ?? new Set()
    this.listeners.set(type, set.add(listener))
  }

  removeEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.get(type)?.delete(listener)
  }

  close() {
    this.readyState = FakeEventSource.CLOSED
  }

  /** Phát sự kiện như máy chủ gửi; `open` và `error` không có dữ liệu. */
  emit(type: string, data?: unknown) {
    if (type === "open") this.readyState = FakeEventSource.OPEN
    const event =
      data === undefined
        ? new Event(type)
        : new MessageEvent(type, { data: JSON.stringify(data) })
    act(() => {
      for (const listener of this.listeners.get(type) ?? []) listener(event)
    })
  }

  static latest() {
    return FakeEventSource.instances.at(-1)
  }

  static reset() {
    FakeEventSource.instances = []
  }
}
