import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import {
  JWT_ACCESS_SECRET,
  JWT_REFRESH_SECRET,
  JWT_ACCESS_EXPIRES,
  JWT_REFRESH_EXPIRES,
} from "../config/constants";
import { Session } from "../models/Session";
import { logger } from "../lib/logger";

export interface JWTPayload {
  sub: string;
  username: string;
  deviceId: string;
  sessionId: string;
  iat?: number;
  exp?: number;
}

/**
 * Sign a short-lived access token (15 min by default).
 */
export function signAccessToken(payload: Omit<JWTPayload, "iat" | "exp">): string {
  return jwt.sign(payload, JWT_ACCESS_SECRET, { expiresIn: JWT_ACCESS_EXPIRES } as jwt.SignOptions);
}

/**
 * Sign a long-lived refresh token (7 days by default).
 */
export function signRefreshToken(payload: Omit<JWTPayload, "iat" | "exp">): string {
  return jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES } as jwt.SignOptions);
}

/**
 * Verify and decode an access token.
 * Throws if expired or invalid.
 */
export function verifyAccessToken(token: string): JWTPayload {
  return jwt.verify(token, JWT_ACCESS_SECRET) as JWTPayload;
}

/**
 * Verify and decode a refresh token.
 * Throws if expired or invalid.
 */
export function verifyRefreshToken(token: string): JWTPayload {
  return jwt.verify(token, JWT_REFRESH_SECRET) as JWTPayload;
}

/**
 * Create a new session in the database and return the token pair.
 */
export async function createSession(params: {
  userId: string;
  username: string;
  deviceId: string;
  deviceName: string;
  userAgent: string;
  ip: string;
}): Promise<{ accessToken: string; refreshToken: string; sessionId: string }> {
  const sessionId = uuidv4();

  const refreshExpiresAt = new Date();
  refreshExpiresAt.setDate(refreshExpiresAt.getDate() + 7);

  const tokenPayload: Omit<JWTPayload, "iat" | "exp"> = {
    sub: params.userId,
    username: params.username,
    deviceId: params.deviceId,
    sessionId,
  };

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken(tokenPayload);

  await Session.create({
    userId: params.userId,
    refreshToken,
    deviceId: params.deviceId,
    deviceName: params.deviceName,
    userAgent: params.userAgent,
    ip: params.ip,
    isValid: true,
    expiresAt: refreshExpiresAt,
  });

  logger.info({ userId: params.userId, sessionId, deviceId: params.deviceId }, "Session created");

  return { accessToken, refreshToken, sessionId };
}

/**
 * Rotate a refresh token — invalidate the old one and issue a new pair.
 * This prevents refresh token reuse.
 */
export async function rotateRefreshToken(oldRefreshToken: string): Promise<{ accessToken: string; refreshToken: string } | null> {
  const session = await Session.findOne({ refreshToken: oldRefreshToken, isValid: true });
  if (!session) return null;

  session.isValid = false;
  await session.save();

  const decoded = verifyRefreshToken(oldRefreshToken);

  const newRefreshExpiresAt = new Date();
  newRefreshExpiresAt.setDate(newRefreshExpiresAt.getDate() + 7);

  const tokenPayload: Omit<JWTPayload, "iat" | "exp"> = {
    sub: decoded.sub,
    username: decoded.username,
    deviceId: decoded.deviceId,
    sessionId: decoded.sessionId,
  };

  const newAccessToken = signAccessToken(tokenPayload);
  const newRefreshToken = signRefreshToken(tokenPayload);

  await Session.create({
    userId: decoded.sub,
    refreshToken: newRefreshToken,
    deviceId: decoded.deviceId,
    deviceName: session.deviceName,
    userAgent: session.userAgent,
    ip: session.ip,
    isValid: true,
    expiresAt: newRefreshExpiresAt,
  });

  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
}

/**
 * Invalidate all sessions for a user (force logout everywhere).
 */
export async function revokeAllSessions(userId: string): Promise<void> {
  await Session.updateMany({ userId, isValid: true }, { isValid: false });
  logger.info({ userId }, "All sessions revoked");
}

/**
 * Invalidate a specific session.
 */
export async function revokeSession(refreshToken: string): Promise<void> {
  await Session.updateOne({ refreshToken }, { isValid: false });
}
