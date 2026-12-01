import { randomInt } from "node:crypto"

let last = 0n

/**
 * ID tin nhắn tăng dần theo thời gian (mili giây × 10^6 + phần ngẫu nhiên) để
 * thứ tự messageId giảm dần trùng thứ tự gửi như hợp đồng C-047 yêu cầu.
 * Trong cùng tiến trình luôn lớn hơn ID vừa cấp.
 */
export function nextMessageId(now = Date.now()): bigint {
  const candidate = BigInt(now) * 1_000_000n + BigInt(randomInt(0, 1_000_000))
  last = candidate > last ? candidate : last + 1n
  return last
}
