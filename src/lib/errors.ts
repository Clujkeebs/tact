/** Structured API errors. Every handler maps these to a stable JSON envelope. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ValidationError extends ApiError {
  constructor(message: string, readonly issues: unknown) {
    super(400, "invalid_input", message, { issues }, false);
    this.name = "ValidationError";
  }
}

export class AuthError extends ApiError {
  constructor(message: string, status = 401, code = "unauthorized") {
    super(status, code, message);
    this.name = "AuthError";
  }
}

export class RateLimitError extends ApiError {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
    details?: unknown,
  ) {
    super(429, "rate_limited", message, details, true);
    this.name = "RateLimitError";
  }
}

export class NotFoundError extends ApiError {
  constructor(message: string) {
    super(404, "not_found", message);
    this.name = "NotFoundError";
  }
}

export class ServiceError extends ApiError {
  constructor(code: string, message: string, status = 503, details?: unknown) {
    super(status, code, message, details, false);
    this.name = "ServiceError";
  }
}
