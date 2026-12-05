import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { createHmac, randomInt } from "node:crypto"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { MailService } from "../../infrastructure/mail/mail.service.js"
import { RedisService } from "../../infrastructure/redis/redis.service.js"
import { PasswordService } from "../auth/password.service.js"
import { toSecond } from "../shop-orders/order-values.js"
import { newWallet } from "./wallet-row.js"

// Quên mã PIN ví (C-065, S-069): gửi mã xác nhận 6 số tới email tài khoản trong phiên,
// mã hiệu lực 10 phút và bị hủy sau 5 lần nhập sai (dùng chung kho mã khôi phục Redis).

const SEND_INTERVAL_SECONDS = 60

@Injectable()
export class WalletPinRecoveryService {
  private readonly logger = new Logger(WalletPinRecoveryService.name)

  constructor(
    private readonly config: ConfigService,
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly passwords: PasswordService,
    @Inject(MailService) private readonly mail: MailService | null
  ) {}

  private key(userId: bigint) {
    return "wallet-pin:code:" + userId
  }

  private digest(key: string, code: string) {
    return createHmac("sha256", this.config.getOrThrow<string>("JWT_SECRET"))
      .update("wallet-pin-recovery:" + key + ":" + code)
      .digest("hex")
  }

  /** Gửi mã xác nhận tới email tài khoản; tối đa một lần mỗi phút. */
  async request(userId: bigint) {
    if (!this.mail)
      throw new ServiceUnavailableException({
        code: "RECOVERY_UNAVAILABLE",
        message: "Gửi mã qua email tạm thời không khả dụng",
      })
    const allowed = await this.redis.reserveRecoveryRequest(
      "wallet-pin:send:" + userId,
      1,
      SEND_INTERVAL_SECONDS
    )
    if (!allowed)
      throw new HttpException(
        {
          code: "TOO_MANY_REQUESTS",
          message: "Vui lòng đợi 1 phút trước khi gửi lại mã",
        },
        HttpStatus.TOO_MANY_REQUESTS
      )
    const user = await this.db.nguoiDung.findUniqueOrThrow({
      where: { idNguoiDung: userId },
      select: { email: true },
    })
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0")
    const key = this.key(userId)
    await this.redis.storeRecoveryCode(key, this.digest(key, code))
    void this.mail
      .send({
        to: user.email,
        subject: "Mã khôi phục mã PIN Ví Anhà",
        text:
          "Mã xác nhận để đặt lại mã PIN Ví Anhà của bạn là " +
          code +
          ". Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.",
      })
      .catch(() => this.logger.warn("Không gửi được email khôi phục mã PIN"))
  }

  /** Đặt PIN mới bằng mã xác nhận; gỡ khóa do nhập sai PIN. */
  async reset(
    userId: bigint,
    input: { code: string; pin: string },
    now = new Date()
  ) {
    const key = this.key(userId)
    if (
      !(await this.redis.consumeRecoveryCode(key, this.digest(key, input.code)))
    )
      throw new BadRequestException({
        code: "INVALID_RECOVERY_CODE",
        message: "Mã xác nhận không đúng hoặc đã hết hạn",
      })
    const at = toSecond(now)
    const wallet = await this.db.viDienTu.upsert({
      where: { idNguoiDung: userId },
      create: newWallet(userId, at),
      update: {},
      select: { trangThai: true },
    })
    if (wallet.trangThai === "BiKhoa")
      throw new ConflictException({
        code: "WALLET_LOCKED",
        message: "Ví đang bị khóa",
      })
    await this.db.viDienTu.updateMany({
      where: { idNguoiDung: userId },
      data: {
        maPinHash: await this.passwords.hash(input.pin),
        soLanNhapSaiPin: 0,
        khoaTamDen: null,
        updatedAt: at,
      },
    })
  }
}
