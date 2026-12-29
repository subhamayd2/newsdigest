type AppwriteLikeError = {
  code?: number;
  type?: string;
  message?: string;
};

const NETWORK_ERROR =
  "Couldn't reach the authentication service. Check your connection and try again.";
const GENERIC_ERROR = "Something went wrong. Please try again.";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  user_invalid_credentials: "Incorrect email or password.",
  user_already_exists: "An account with this email already exists. Try signing in.",
  user_email_already_exists: "An account with this email already exists. Try signing in.",
  user_blocked: "This account has been blocked.",
  user_not_found: "No account was found for that email.",
  user_invalid_token: "This reset link is invalid or has expired. Request a new one.",
  user_password_mismatch: "The passwords do not match.",
  general_rate_limit_exceeded: "Too many attempts. Please wait a moment and try again.",
  general_argument_invalid: "Please check the details you entered and try again.",
  general_unauthorized_scope: "Authentication is temporarily unavailable. Please try again later.",
};

export function mapAuthError(error: unknown): string {
  if (error instanceof TypeError) {
    return NETWORK_ERROR;
  }

  if (typeof error === "object" && error !== null) {
    const { code, type, message } = error as AppwriteLikeError;

    if (type && AUTH_ERROR_MESSAGES[type]) {
      return AUTH_ERROR_MESSAGES[type];
    }

    if (code === 409) {
      return AUTH_ERROR_MESSAGES.user_already_exists;
    }

    if (code === 429) {
      return AUTH_ERROR_MESSAGES.general_rate_limit_exceeded;
    }

    if (code === 401) {
      return "Your session could not be verified. Please sign in again.";
    }

    if (typeof message === "string" && /network|failed to fetch|load failed/i.test(message)) {
      return NETWORK_ERROR;
    }

    if (typeof code === "number" && code >= 500) {
      return "The authentication service is having trouble. Please try again shortly.";
    }
  }

  return GENERIC_ERROR;
}

export function isUserNotFoundError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const { code, type } = error as AppwriteLikeError;
  return type === "user_not_found" || code === 404;
}
