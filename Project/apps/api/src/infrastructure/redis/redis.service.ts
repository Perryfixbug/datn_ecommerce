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

  constructor(config: ConfigService) {
    const url = config.get<string>("REDIS_URL")
    if (!url) throw new Error("REDIS_URL is required")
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
    await this.client.quit()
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
