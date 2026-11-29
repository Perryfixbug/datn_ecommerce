export class SessionExpiredError extends Error {
  constructor() {
    super("Phiên truy cập đã hết hạn")
    this.name = "SessionExpiredError"
  }
}
