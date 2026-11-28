import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"

it("fails startup promptly when Redis is unavailable", async () => {
  const server = new RedisService(
    new ConfigService({ REDIS_URL: "redis://127.0.0.1:1" })
  )
  await expect(server.onModuleInit()).rejects.toThrow(
    "Cannot connect to Redis; check REDIS_URL and start the Redis service"
  )
})
