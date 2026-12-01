// Báo access token bị backend từ chối (401) để server điều hướng sang làm mới
// phiên thay vì coi như người bán chưa đăng nhập.
export class SessionExpiredError extends Error {
  constructor() {
    super("Phiên truy cập đã hết hạn")
    this.name = "SessionExpiredError"
  }
}
