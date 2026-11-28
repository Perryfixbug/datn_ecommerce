import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Queue, Worker } from "bullmq"
import type { MailMessage } from "../mail/mail.service.js"
import { MailService } from "../mail/mail.service.js"

const QUEUE_NAME = "mail"
const JOB_NAME = "send-mail"

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly queue: Queue<MailMessage>
  private readonly worker: Worker<MailMessage>
  private readonly logger = new Logger(QueueService.name)

  constructor(config: ConfigService, mail: MailService) {
    const redisUrl = config.get<string>("REDIS_URL")
    if (!redisUrl) throw new Error("REDIS_URL is required")
    const url = new URL(redisUrl)
    if (url.protocol !== "redis:" && url.protocol !== "rediss:") {
      throw new Error("REDIS_URL must be a Redis URL")
    }
    const db = url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0
    if (!Number.isInteger(db) || db < 0)
      throw new Error("REDIS_URL has invalid database number")
    const connection = {
      host: url.hostname,
      port: Number(url.port || 6379),
      username: decodeURIComponent(url.username) || undefined,
      password: decodeURIComponent(url.password) || undefined,
      db,
      ...(url.protocol === "rediss:" ? { tls: {} } : {}),
    }
    this.queue = new Queue<MailMessage>(QUEUE_NAME, { connection })
    this.worker = new Worker<MailMessage>(
      QUEUE_NAME,
      async (job) => {
        if (job.name !== JOB_NAME) throw new Error("Unknown queue job")
        await mail.send(job.data)
      },
      { connection: { ...connection, maxRetriesPerRequest: null } }
    )
    this.queue.on("error", (error) => this.logger.error(error.message))
    this.worker.on("error", (error) => this.logger.error(error.message))
    this.worker.on("failed", (job, error) =>
      this.logger.error(
        "Mail job " + (job?.id ?? "unknown") + " failed: " + error.message
      )
    )
  }

  async enqueueMail(message: MailMessage): Promise<string | undefined> {
    const job = await this.queue.add(JOB_NAME, message, {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: false,
    })
    return job.id
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.worker.close()
    } finally {
      await this.queue.close()
    }
  }
}
