export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export function createApiError(statusCode: number, message: string, details?: unknown): ApiError {
  return new ApiError(statusCode, message, details);
}

export function notFound(resource: string): ApiError {
  return new ApiError(404, `${resource} not found`);
}

export function forbidden(message = "Forbidden"): ApiError {
  return new ApiError(403, message);
}

export function unauthorized(message = "Unauthorized"): ApiError {
  return new ApiError(401, message);
}

export function badRequest(message: string, details?: unknown): ApiError {
  return new ApiError(400, message, details);
}

export function conflict(message: string): ApiError {
  return new ApiError(409, message);
}
