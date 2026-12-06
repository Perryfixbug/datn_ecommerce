import "reflect-metadata"
import { ConfigService } from "@nestjs/config"
import { MailService } from "../src/infrastructure/mail/mail.service.js"
import { jest } from "@jest/globals"
import nodemailer from "nodemailer"
describe("MailService", () => {
  afterEach(() => jest.restoreAllMocks())
  it("passes configured SMTP settings and message to transport", async () => {
    const sendMail = jest.fn<() => Promise<unknown>>().mockResolvedValue({})
    const createTransport = jest
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({ sendMail } as never)
    const mail = new MailService(
      new ConfigService({
        SMTP_HOST: "smtp.example.test",
        SMTP_PORT: "587",
        SMTP_USER: "account",
        SMTP_PASSWORD: "password",
        SMTP_FROM: "mail@example.test",
      })
    )
    const message = {
      to: "buyer@example.test",
      subject: "Order received",
      text: "Thank you",
    }
    await mail.send(message)
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.example.test",
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: "account", pass: "password" },
    })
    expect(sendMail).toHaveBeenCalledWith({
      from: "mail@example.test",
      ...message,
    })
  })
  it("does not force STARTTLS on an unauthenticated relay such as Mailpit", () => {
    const createTransport = jest
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({ sendMail: jest.fn() } as never)
    new MailService(
      new ConfigService({
        SMTP_HOST: "mailpit",
        SMTP_PORT: "1025",
        SMTP_FROM: "no-reply@example.test",
      })
    )
    expect(createTransport).toHaveBeenCalledWith({
      host: "mailpit",
      port: 1025,
      secure: false,
      requireTLS: false,
    })
  })
  it("rejects incomplete SMTP configuration", () => {
    expect(() => new MailService(new ConfigService({}))).toThrow()
    expect(
      () =>
        new MailService(
          new ConfigService({
            SMTP_HOST: "smtp.example.test",
            SMTP_PORT: "0",
            SMTP_FROM: "mail@example.test",
          })
        )
    ).toThrow()
  })
  it("propagates delivery failure so a queue worker can retry", async () => {
    const sendMail = jest
      .fn<() => Promise<unknown>>()
      .mockRejectedValue(new Error("SMTP unavailable"))
    jest
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({ sendMail } as never)
    const mail = new MailService(
      new ConfigService({
        SMTP_HOST: "smtp.example.test",
        SMTP_PORT: "465",
        SMTP_FROM: "mail@example.test",
      })
    )
    await expect(
      mail.send({ to: "buyer@example.test", subject: "Hi", text: "Hi" })
    ).rejects.toThrow("SMTP unavailable")
  })
})
