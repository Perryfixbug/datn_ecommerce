export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60
export const ACCESS_BLACKLIST_PREFIX = "auth:access:blacklist:"

// Chống dò mật khẩu: đếm số lần đăng nhập sai trong một cửa sổ thời gian.
// Vượt ngưỡng thì tạm khóa đăng nhập (429) cho tới khi hết cửa sổ.
export const LOGIN_FAILURE_WINDOW_SECONDS = 15 * 60
export const LOGIN_FAILURE_LIMIT_EMAIL = 5
export const LOGIN_FAILURE_LIMIT_IP = 20
export const LOGIN_FAILURE_EMAIL_PREFIX = "auth:login:fail:email:"
export const LOGIN_FAILURE_IP_PREFIX = "auth:login:fail:ip:"
