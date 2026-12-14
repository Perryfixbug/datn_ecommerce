import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { createHash, randomBytes } from "node:crypto"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import { RedisService } from "../../infrastructure/redis/redis.service.js"
import {
  ACCESS_BLACKLIST_PREFIX,
  LOGIN_FAILURE_EMAIL_PREFIX,
  LOGIN_FAILURE_IP_PREFIX,
  LOGIN_FAILURE_LIMIT_EMAIL,
  LOGIN_FAILURE_LIMIT_IP,
  LOGIN_FAILURE_WINDOW_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
} from "./auth.constants.js"
import { JwtService } from "./jwt.service.js"
import { PasswordService } from "./password.service.js"
import type { AuthUser, TokenPair } from "./auth.types.js"

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwt: JwtService,
    private readonly password: PasswordService,
    private readonly config: ConfigService
  ) {}

  async login(
    email: string,
    password: string,
    ip = "unknown"
  ): Promise<TokenPair & { user: AuthUser }> {
    const emailKey = LOGIN_FAILURE_EMAIL_PREFIX + email.toLowerCase()
    const ipKey = LOGIN_FAILURE_IP_PREFIX + this.hashIp(ip)
    await this.guardLoginAttempts(emailKey, ipKey)

    const users = await this.prisma.nguoiDung.findMany({ where: { email } })
    const user = users.length === 1 ? users[0] : undefined
    if (
      !user ||
      user.trangThai !== "HoatDong" ||
      !(await this.password.verify(password, user.matKhauHash))
    ) {
      await this.recordLoginFailure(emailKey, ipKey)
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Email hoặc mật khẩu không đúng",
      })
    }
    // Đăng nhập đúng thì xóa bộ đếm theo email để không tích lũy oan.
    await this.redis.remove(emailKey)
    const publicUser = this.toAuthUser(user)
    const tokens = await this.issueTokens(publicUser, user.authVersion)
    return { ...tokens, user: publicUser }
  }

  /** Băm IP để không lưu địa chỉ thô trong Redis. */
  private hashIp(ip: string) {
    return createHash("sha256").update(ip).digest("hex")
  }

  /** Vượt ngưỡng sai theo email hoặc theo IP thì tạm khóa đăng nhập (429). */
  private async guardLoginAttempts(emailKey: string, ipKey: string) {
    const [emailFails, ipFails] = await Promise.all([
      this.redis.counter(emailKey),
      this.redis.counter(ipKey),
    ])
    if (
      emailFails >= LOGIN_FAILURE_LIMIT_EMAIL ||
      ipFails >= LOGIN_FAILURE_LIMIT_IP
    )
      throw new HttpException(
        {
          code: "LOGIN_RATE_LIMITED",
          message:
            "Đăng nhập sai quá nhiều lần. Tài khoản tạm thời bị khóa đăng nhập, vui lòng thử lại sau ít phút.",
        },
        HttpStatus.TOO_MANY_REQUESTS
      )
  }

  private async recordLoginFailure(emailKey: string, ipKey: string) {
    await Promise.all([
      this.redis.incrementCounter(emailKey, LOGIN_FAILURE_WINDOW_SECONDS),
      this.redis.incrementCounter(ipKey, LOGIN_FAILURE_WINDOW_SECONDS),
    ])
  }

  async refresh(refreshToken: string): Promise<TokenPair & { user: AuthUser }> {
    const tokenHash = this.hashRefreshToken(refreshToken)
    const current = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { nguoiDung: true },
    })
    if (
      !current ||
      current.revokedAt ||
      current.expiresAt <= new Date() ||
      current.nguoiDung.trangThai !== "HoatDong"
    )
      throw new UnauthorizedException({
        code: "INVALID_REFRESH_TOKEN",
        message: "Refresh token không hợp lệ",
      })
    const user = this.toAuthUser(current.nguoiDung)
    const nextRaw = this.createRefreshToken()
    const next = await this.prisma.$transaction(async (tx) => {
      const active = await tx.nguoiDung.updateMany({
        where: {
          idNguoiDung: current.idNguoiDung,
          trangThai: "HoatDong",
          authVersion: current.nguoiDung.authVersion,
        },
        data: { lanDangNhapCuoi: new Date() },
      })
      if (active.count !== 1)
        throw new UnauthorizedException({
          code: "INVALID_REFRESH_TOKEN",
          message: "Refresh token không hợp lệ",
        })
      const created = await tx.refreshToken.create({
        data: {
          id: this.nextId(),
          tokenHash: this.hashRefreshToken(nextRaw),
          idNguoiDung: current.idNguoiDung,
          expiresAt: this.refreshExpiry(),
        },
      })
      const updated = await tx.refreshToken.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: new Date(), replacedById: created.id },
      })
      if (updated.count !== 1)
        throw new UnauthorizedException({
          code: "INVALID_REFRESH_TOKEN",
          message: "Refresh token không hợp lệ",
        })
      return created
    })
    const accessToken = await this.jwt.signAccessToken(
      user,
      current.nguoiDung.authVersion
    )
    void next
    return { accessToken, refreshToken: nextRaw, user }
  }

  async logout(
    refreshToken: string | undefined,
    accessToken: string | undefined
  ) {
    if (refreshToken)
      await this.prisma.refreshToken.updateMany({
        where: {
          tokenHash: this.hashRefreshToken(refreshToken),
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      })
    if (accessToken) {
      const claims = await this.jwt
        .verifyAccessToken(accessToken)
        .catch(() => undefined)
      if (claims?.jti && claims.exp)
        await this.redis.setBlacklist(
          ACCESS_BLACKLIST_PREFIX + claims.jti,
          Math.max(1, claims.exp - Math.floor(Date.now() / 1000))
        )
    }
    return { success: true }
  }

  async me(user: AuthUser) {
    return user
  }

  private async issueTokens(
    user: AuthUser,
    authVersion: number
  ): Promise<TokenPair> {
    const refreshToken = this.createRefreshToken()
    await this.prisma.$transaction(async (tx) => {
      const active = await tx.nguoiDung.updateMany({
        where: {
          idNguoiDung: BigInt(user.id),
          trangThai: "HoatDong",
          authVersion,
        },
        data: { lanDangNhapCuoi: new Date() },
      })
      if (active.count !== 1)
        throw new UnauthorizedException({
          code: "INVALID_CREDENTIALS",
          message: "Tài khoản không còn hoạt động",
        })
      await tx.refreshToken.create({
        data: {
          id: this.nextId(),
          tokenHash: this.hashRefreshToken(refreshToken),
          idNguoiDung: BigInt(user.id),
          expiresAt: this.refreshExpiry(),
        },
      })
    })
    return {
      accessToken: await this.jwt.signAccessToken(user, authVersion),
      refreshToken,
    }
  }

  private toAuthUser(user: {
    idNguoiDung: bigint
    email: string
    hoTen: string
    vaiTro: string
  }): AuthUser {
    return {
      id: user.idNguoiDung.toString(),
      email: user.email,
      name: user.hoTen,
      role: user.vaiTro,
    }
  }
  private createRefreshToken() {
    return randomBytes(48).toString("base64url")
  }
  private hashRefreshToken(value: string) {
    return createHash("sha256").update(value).digest("hex")
  }
  private refreshExpiry() {
    return new Date(
      Date.now() +
        Number(
          this.config.get("JWT_REFRESH_TTL_SECONDS", REFRESH_TOKEN_TTL_SECONDS)
        ) *
          1000
    )
  }
  private nextId() {
    return BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000))
  }
}
