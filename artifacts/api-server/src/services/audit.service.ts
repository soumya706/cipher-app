import { SecurityLog, SecurityEventType } from "../models/SecurityLog";
import { logger } from "../lib/logger";

interface AuditParams {
  userId?: string;
  event: SecurityEventType;
  ip: string;
  userAgent: string;
  metadata?: Record<string, unknown>;
  severity?: "low" | "medium" | "high" | "critical";
}

const SEVERITY_MAP: Partial<Record<SecurityEventType, "low" | "medium" | "high" | "critical">> = {
  login_failure: "medium",
  login_locked: "high",
  message_tampered: "critical",
  suspicious_activity: "high",
  rate_limited: "medium",
  password_change: "medium",
  session_revoked: "low",
  twofa_enabled: "low",
  twofa_disabled: "medium",
};

/**
 * Log a security event to the SecurityLog collection.
 * Non-blocking — errors are logged but not thrown.
 */
export async function auditLog(params: AuditParams): Promise<void> {
  const severity = params.severity ?? SEVERITY_MAP[params.event] ?? "low";

  try {
    await SecurityLog.create({
      userId: params.userId,
      event: params.event,
      ip: params.ip,
      userAgent: params.userAgent,
      metadata: params.metadata,
      severity,
    });

    if (severity === "high" || severity === "critical") {
      logger.warn(
        { event: params.event, userId: params.userId, ip: params.ip, severity, metadata: params.metadata },
        "Security event logged"
      );
    }
  } catch (err) {
    logger.error({ err, event: params.event }, "Failed to write audit log");
  }
}

/**
 * Get recent security events for a user (for their audit dashboard).
 */
export async function getUserAuditLog(userId: string, limit = 50) {
  return SecurityLog.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

/**
 * Count failed login attempts from an IP in the last 15 minutes.
 */
export async function countRecentFailedLogins(ip: string): Promise<number> {
  const since = new Date(Date.now() - 15 * 60 * 1000);
  return SecurityLog.countDocuments({
    event: "login_failure",
    ip,
    createdAt: { $gte: since },
  });
}
