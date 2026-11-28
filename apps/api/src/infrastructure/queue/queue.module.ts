import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { MailModule } from "../mail/mail.module.js"
import { QueueService } from "./queue.service.js"

@Module({
  imports: [ConfigModule, MailModule],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
