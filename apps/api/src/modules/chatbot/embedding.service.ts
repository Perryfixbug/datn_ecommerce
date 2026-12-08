import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common"
import { LocalEmbedder } from "./local-embedder.js"

/** Embedding câu hỏi bằng model chạy tại chỗ (multilingual-e5-small). */
@Injectable()
export class EmbeddingService implements OnApplicationBootstrap {
  private readonly logger = new Logger(EmbeddingService.name)
  private readonly embedder = new LocalEmbedder()

  /** Production nạp model ngay khi khởi động, không chặn ứng dụng. */
  onApplicationBootstrap() {
    if (process.env.NODE_ENV !== "production") return
    this.embedder.warmUp().then(
      () => this.logger.log("Đã nạp model embedding"),
      (error: unknown) =>
        this.logger.warn(
          `Chưa nạp được model embedding: ${error instanceof Error ? error.message : String(error)}`
        )
    )
  }

  embed(texts: string[]) {
    return this.embedder.embed(texts)
  }
}
