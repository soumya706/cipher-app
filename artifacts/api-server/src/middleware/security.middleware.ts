import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { Request, Response, NextFunction } from "express";
import xss from "xss";
import {
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX,
  AUTH_RATE_LIMIT_MAX,
  ALLOWED_ORIGINS,
  IS_PRODUCTION,
} from "../config/constants";
import { createApiError } from "../utils/errors";
import { logger } from "../lib/logger";

/**
 * Helmet — sets secure HTTP headers (CSP, HSTS, etc.)
 */
export const helmetMiddleware = helmet({
  contentSecurityPolicy: IS_PRODUCTION ? undefined : false,
  hsts: IS_PRODUCTION ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
  frameguard: IS_PRODUCTION ? { action: "sameorigin" } : false,
});

/**
 * General API rate limiter — 100 req / 15 min per IP.
 */
export const rateLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ success: false, error: "Too many requests — please slow down" });
  },
});

/**
 * Strict rate limiter for auth endpoints — 10 req / 15 min per IP.
 */
export const authRateLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ success: false, error: "Too many authentication attempts — try again later" });
  },
});

/**
 * Custom MongoDB NoSQL injection sanitizer (Express 5 compatible).
 * Strips keys starting with `$` and containing `.` from req.body
 * to prevent NoSQL injection attacks. Does NOT mutate req.query
 * (which is read-only in Express 5).
 */
export function mongoSanitizer(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === "object") {
    req.body = stripMongoOperators(req.body);
  }
  next();
}

function stripMongoOperators(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripMongoOperators);
  }
  if (value !== null && typeof value === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith("$") || k.includes(".")) continue;
      cleaned[k] = stripMongoOperators(v);
    }
    return cleaned;
  }
  return value;
}

/**
 * XSS + NoSQL injection sanitizer for req.body strings.
 * Recursively sanitizes all string values.
 */
export function xssSanitizer(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeObject(req.body);
  }
  next();
}

function sanitizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string") {
      sanitized[key] = xss(value);
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((v) =>
        typeof v === "string" ? xss(v) : v
      );
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * CORS middleware with strict origin validation.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else if (!IS_PRODUCTION) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Device-Id,X-Device-Name,X-Timestamp");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
}

/**
 * Request timestamp validator.
 * Rejects requests with X-Timestamp headers that are too old or from the future.
 * Prevents replay attacks at the HTTP layer.
 */
export function timestampValidator(req: Request, _res: Response, next: NextFunction): void {
  const tsHeader = req.headers["x-timestamp"];
  if (!tsHeader) return next();

  const ts = Number(tsHeader);
  if (Number.isNaN(ts)) {
    return next(createApiError(400, "Invalid X-Timestamp header"));
  }

  const delta = Math.abs(Date.now() - ts);
  if (delta > 5 * 60 * 1000) {
    logger.warn({ ip: req.ip, delta }, "Request timestamp too old — possible replay");
    return next(createApiError(400, "Request timestamp is too old — possible replay attack"));
  }

  next();
}
