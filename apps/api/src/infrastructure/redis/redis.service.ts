import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Redis } from "ioredis"

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly client: InstanceType<typeof Redis>
  private readonly url: string
  private subscriber: InstanceType<typeof Redis> | null = null
  private readonly listeners = new Map<string, Set<(message: string) => void>>()

  constructor(config: ConfigService) {
    const url = config.get<string>("REDIS_URL")
    if (!url) throw new Error("REDIS_URL is required")
    this.url = url
    this.client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    })
    this.client.on("error", () => undefined)
  }

  async onModuleInit() {
    try {
      await this.client.connect()
      await this.client.ping()
    } catch {
      this.client.disconnect()
      throw new Error(
        "Cannot connect to Redis; check REDIS_URL and start the Redis service"
      )
    }
  }

  async onModuleDestroy() {
    if (this.subscriber) await this.subscriber.quit().catch(() => undefined)
    await this.client.quit()
  }

  /** Thêm vào cuối danh sách, chỉ giữ `max` phần tử cuối và gia hạn TTL. */
  async pushRecent(
    key: string,
    value: string,
    max: number,
    ttlSeconds: number
  ) {
    await this.client
      .multi()
      .rpush(key, value)
      .ltrim(key, -max, -1)
      .expire(key, ttlSeconds)
      .exec()
  }

  async readRecent(key: string) {
    return this.client.lrange(key, 0, -1)
  }

  async addMember(key: string, member: string, ttlSeconds: number) {
    await this.client.multi().sadd(key, member).expire(key, ttlSeconds).exec()
  }

  async members(key: string) {
    return this.client.smembers(key)
  }

  async remove(...keys: string[]) {
    if (keys.length) await this.client.del(...keys)
  }

  async publish(channel: string, message: string) {
    await this.client.publish(channel, message)
  }

  /**
   * Nhận tin của một kênh pub/sub; trả hàm hủy. Mọi kênh dùng chung một kết nối
   * subscriber, chỉ SUBSCRIBE khi có người nghe đầu tiên và UNSUBSCRIBE khi hết.
   */
  async subscribe(channel: string, listener: (message: string) => void) {
    const subscriber = this.subscriberClient()
    let listeners = this.listeners.get(channel)
    if (!listeners) {
      listeners = new Set()
      this.listeners.set(channel, listeners)
      await subscriber.subscribe(channel)
    }
    listeners.add(listener)
    return () => {
      const current = this.listeners.get(channel)
      if (!current?.delete(listener) || current.size > 0) return
      this.listeners.delete(channel)
      void subscriber.unsubscribe(channel).catch(() => undefined)
    }
  }

  private subscriberClient() {
    if (this.subscriber) return this.subscriber
    // Kết nối ở chế độ subscribe không chạy được lệnh khác nên tách riêng; tự kết nối
    // lại và đăng ký lại các kênh khi Redis khởi động lại.
    const subscriber = new Redis(this.url, {
      maxRetriesPerRequest: null,
      retryStrategy: (times: number) => Math.min(times * 200, 5000),
    })
    subscriber.on("error", () => undefined)
    subscriber.on("message", (channel: string, message: string) => {
      for (const listener of this.listeners.get(channel) ?? [])
        listener(message)
    })
    this.subscriber = subscriber
    return subscriber
  }

  async setBlacklist(key: string, ttlSeconds: number) {
    if (ttlSeconds <= 0) return
    await this.client.set(key, "1", "EX", ttlSeconds)
  }

  async isBlacklisted(key: string) {
    return (await this.client.exists(key)) === 1
  }

  async reserveRecoveryRequest(key: string, limit: number, seconds: number) {
    const count = await this.client.eval(
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n",
      1,
      key,
      seconds
    )
    return Number(count) <= limit
  }

  /** Đọc giá trị một bộ đếm; không có khóa thì trả 0. */
  async counter(key: string) {
    const value = await this.client.get(key)
    return value ? Number(value) : 0
  }

  /** Tăng bộ đếm, đặt hạn sống ở lần đầu, trả về giá trị mới. */
  async incrementCounter(key: string, seconds: number) {
    const count = await this.client.eval(
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n",
      1,
      key,
      seconds
    )
    return Number(count)
  }

  async storeRecoveryCode(key: string, digest: string) {
    await this.client
      .multi()
      .set(key, digest, "EX", 600)
      .del(key + ":attempts")
      .exec()
  }

  async consumeRecoveryCode(key: string, digest: string) {
    const consumed = await this.client.eval(
      `
      local code = redis.call('GET', KEYS[1])
      if not code then return 0 end
      if code == ARGV[1] then
        redis.call('DEL', KEYS[1], KEYS[2])
        return 1
      end
      if redis.call('INCR', KEYS[2]) >= 5 then
        redis.call('DEL', KEYS[1], KEYS[2])
      else
        redis.call('PEXPIRE', KEYS[2], redis.call('PTTL', KEYS[1]))
      end
      return 0
      `,
      2,
      key,
      key + ":attempts",
      digest
    )
    return consumed === 1
  }
}
