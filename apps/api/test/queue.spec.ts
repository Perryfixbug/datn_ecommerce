import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import { jest } from "@jest/globals"
import { Queue, Worker } from "bullmq"
import { QueueService } from "../src/infrastructure/queue/queue.service.js"
import { MailService } from "../src/infrastructure/mail/mail.service.js"

afterEach(() => jest.restoreAllMocks())
it("rejects invalid Redis configuration", () => {
  expect(
    () =>
      new QueueService(new ConfigService({ REDIS_URL: "http://invalid" }), {
        send: async () => undefined,
      } as MailService)
  ).toThrow()
})

it("enqueues mail with retries and closes queue resources", async () => {
  const add = jest
    .spyOn(Queue.prototype, "add")
    .mockResolvedValue({ id: "1" } as never)
  const closeQueue = jest.spyOn(Queue.prototype, "close")
  const closeWorker = jest.spyOn(Worker.prototype, "close")
  const service = new QueueService(
    new ConfigService({ REDIS_URL: "redis://127.0.0.1:6379" }),
    { send: async () => undefined } as MailService
  )
  const message = {
    to: "buyer@example.test",
    subject: "Order received",
    text: "Thank you",
  }
  await service.enqueueMail(message)
  expect(add).toHaveBeenCalledWith("send-mail", message, {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: true,
    removeOnFail: false,
  })
  await service.onModuleDestroy()
  expect(closeWorker).toHaveBeenCalledTimes(1)
  expect(closeQueue).toHaveBeenCalledTimes(1)
})
