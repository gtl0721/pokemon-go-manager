export type AuthErrorLike = {
  code?: string;
  status?: number;
};

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "此連結無法使用，請重新開始驗證流程。",
  email_not_confirmed: "請先完成信箱驗證後再登入。",
  invalid_credentials: "Email 或密碼不正確。",
  network_error: "目前無法連線至登入服務，請稍後再試。",
  otp_expired: "驗證連結已失效，請重新申請。",
  over_request_rate_limit: "操作過於頻繁，請稍後再試。",
  same_password: "新密碼不可與目前密碼相同。",
  session_not_found: "工作階段已失效，請重新登入。",
  user_already_exists: "若此信箱可用，我們會寄送後續指示。",
  weak_password: "密碼強度不足，請使用至少 8 個字元並包含英文字母與數字。",
};

export function mapAuthError(error?: AuthErrorLike | null): string {
  if (!error) {
    return "驗證服務發生未預期錯誤，請稍後再試。";
  }

  if (error.code && AUTH_ERROR_MESSAGES[error.code]) {
    return AUTH_ERROR_MESSAGES[error.code];
  }

  if (error.status === 429) {
    return AUTH_ERROR_MESSAGES.over_request_rate_limit;
  }

  if (error.status && error.status >= 500) {
    return AUTH_ERROR_MESSAGES.network_error;
  }

  return "驗證服務發生未預期錯誤，請稍後再試。";
}
