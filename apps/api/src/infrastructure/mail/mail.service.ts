import { Injectable } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import nodemailer from "nodemailer"

export type MailMessage = {
  to: string
  subject: string
  text: string
  html?: string
}

@Injectable()
export class MailService {
  private readonly transport: ReturnType<typeof nodemailer.createTransport>
  private readonly from: string

  constructor(config: ConfigService) {
    const host = config.get<string>("SMTP_HOST")
    const port = Number(config.get<string>("SMTP_PORT"))
    const from = config.get<string>("SMTP_FROM")
    const user = config.get<string>("SMTP_USER")
    const password = config.get<string>("SMTP_PASSWORD")
    if (
      !host ||
      !from ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      Boolean(user) !== Boolean(password)
    ) {
      throw new Error(
        "SMTP_HOST, SMTP_PORT, SMTP_FROM and matching SMTP_USER/SMTP_PASSWORD are required"
      )
    }
    this.from = from
    // Có tài khoản SMTP thì bắt buộc TLS để không lộ mật khẩu. Relay không đăng nhập
    // (Mailpit) không hỗ trợ STARTTLS nên không ép, nodemailer vẫn tự nâng cấp nếu có.
    this.transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: Boolean(user) && port !== 465,
      ...(user ? { auth: { user, pass: password } } : {}),
    })
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...message })
  }
}
