import { createHmac, randomInt } from "node:crypto"
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { z } from "zod"
import type { BuyerAccountResetPasswordBody } from "../../../../../packages/api-contract/src/generated/shop.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { MailService } from "../../infrastructure/mail/mail.service.js"
import { RedisService } from "../../infrastructure/redis/redis.service.js"
import { AccountService, type AccountRole } from "./account.service.js"

@Injectable()
export class AccountRecoveryService {
  private readonly logger = new Logger(AccountRecoveryService.name)

  constructor(
    private readonly config: ConfigService,
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    @Inject(MailService) private readonly mail: MailService | null,
    private readonly accounts: AccountService
  ) {}

  private digest(value: string) {
    return createHmac("sha256", this.config.getOrThrow<string>("JWT_SECRET"))
      .update("buyer-password-recovery:" + value)
      .digest("hex")
  }

  private account(email: string, role: AccountRole) {
    return this.db.nguoiDung.findFirst({
      where: {
        email: { equals: email, mode: "insensitive" },
        vaiTro: role,
        trangThai: "HoatDong",
      },
      select: { idNguoiDung: true, authVersion: true, email: true },
    })
  }

  async request(email: string, ip: string, role: AccountRole = "NguoiMua") {
    if (!this.mail)
      throw new ServiceUnavailableException({
        code: "RECOVERY_UNAVAILABLE",
        message: "Gửi mã qua email tạm thời không khả dụng",
      })

    const allowedIp = await this.redis.reserveRecoveryRequest(
      "recovery:ip:" + this.digest(ip),
      20,
      600
    )
    if (!allowedIp) return
    const emailScope =
      role === "NguoiBan" ? "recovery:seller:email:" : "recovery:email:"
    const allowedEmail = await this.redis.reserveRecoveryRequest(
      emailScope + this.digest(email.toLowerCase()),
      1,
      60
    )
    if (!allowedEmail) return

    const account = await this.account(email, role)
    if (!account) return
    const otp = String(randomInt(0, 1_000_000)).padStart(6, "0")
    const key = "recovery:code:" + account.idNguoiDung
    await this.redis.storeRecoveryCode(
      key,
      this.digest(key + ":" + account.authVersion + ":" + otp)
    )
    // Trả 202 mà không chờ SMTP để thời gian gửi thư không tiết lộ tài khoản.
    void this.mail
      .send({
        to: account.email,
        subject: "Mã khôi phục mật khẩu Anha",
        text:
          "Mã khôi phục mật khẩu Anha của bạn là " +
          otp +
          ". Mã có hiệu lực trong 10 phút.",
      })
      .catch(() => this.logger.warn("Không gửi được email khôi phục mật khẩu"))
  }

  async reset(
    input: z.infer<typeof BuyerAccountResetPasswordBody>,
    role: AccountRole = "NguoiMua"
  ) {
    if (input.newPassword !== input.confirmPassword)
      throw new BadRequestException({
        code: "PASSWORD_CONFIRMATION_MISMATCH",
        message: "Mật khẩu xác nhận không khớp",
      })

    const account = await this.account(input.email, role)
    const key = "recovery:code:" + account?.idNguoiDung
    if (
      !account ||
      !(await this.redis.consumeRecoveryCode(
        key,
        this.digest(key + ":" + account.authVersion + ":" + input.otp)
      ))
    )
      throw new BadRequestException({
        code: "INVALID_RECOVERY_CODE",
        message: "Mã xác nhận sai hoặc đã hết hạn",
      })

    await this.accounts.replacePassword(
      account.idNguoiDung,
      account.authVersion,
      input.newPassword,
      role
    )
  }
}
