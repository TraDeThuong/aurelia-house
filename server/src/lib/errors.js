export class AppError extends Error {
  constructor(message, status = 500, code = "INTERNAL_ERROR", details = undefined) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function badRequest(message, code = "BAD_REQUEST", details) {
  return new AppError(message, 400, code, details);
}

export function unauthorized(message = "Not authenticated", code = "UNAUTHORIZED") {
  return new AppError(message, 401, code);
}

export function forbidden(message = "Account is inactive or lacks permission", code = "FORBIDDEN") {
  return new AppError(message, 403, code);
}

export function notFound(message = "Resource not found", code = "NOT_FOUND") {
  return new AppError(message, 404, code);
}

export function conflict(message, code = "CONFLICT", details) {
  return new AppError(message, 409, code, details);
}
