import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/errors";
import { logger } from "../lib/logger";

/**
 * Centralized error handler.
 * All unhandled errors flow here — we normalize them to a clean JSON response.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ success: false, error: "Invalid JSON body" });
    return;
  }

  const message = err instanceof Error ? err.message : "Unknown error";
  logger.error({ err, url: req.url, method: req.method }, "Unhandled error");

  res.status(500).json({ success: false, error: "Internal server error" });
}

/**
 * 404 handler — catches routes that don't match any registered handler.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ success: false, error: `Route ${req.method} ${req.path} not found` });
}
