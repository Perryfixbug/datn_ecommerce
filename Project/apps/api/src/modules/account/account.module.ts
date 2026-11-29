import { Module } from "@nestjs/common"
import { ConfigModule, ConfigService } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { MailService } from "../../infrastructure/mail/mail.service.js"
import { AuthModule } from "../auth/auth.module.js"
import { AccountService } from "./account.service.js"
import { AccountRecoveryService } from "./account-recovery.service.js"

@Module({
  imports: [ConfigModule, DatabaseModule, AuthModule],
  providers: [
    AccountService,
    AccountRecoveryService,
    {
      provide: MailService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        [
          "SMTP_HOST",
          "SMTP_PORT",
          "SMTP_FROM",
          "SMTP_USER",
          "SMTP_PASSWORD",
        ].some((key) => config.get<string>(key))
          ? new MailService(config)
          : null,
    },
  ],
  exports: [AccountService, AccountRecoveryService],
})
export class AccountModule {}
