import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcryptjs";
import { User, IUser } from "../models/User";
import { createSession, rotateRefreshToken, revokeAllSessions, revokeSession, verifyRefreshToken } from "../services/token.service";
import { setup2FA, verifyTOTP, hashBackupCodes, verifyBackupCode, generateBackupCodes } from "../services/twofa.service";
import { auditLog } from "../services/audit.service";
import { createApiError, conflict, notFound, badRequest } from "../utils/errors";
import { sendSuccess } from "../utils/response";
import { BCRYPT_SALT_ROUNDS } from "../config/constants";
import { logger } from "../lib/logger";
import { blacklistToken } from "../services/tokenBlacklist";

function getClientIp(req: Request): string {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
}

// Helper — safely get string id from req.user (JWT shape) or IUser (Passport shape)
function uid(user: any): string {
  return user._id?.toString() ?? user.id ?? "";
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { username, email, password, displayName, publicKey, encryptedPrivateKey, keyIv, deviceName } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    const existing = await User.findOne({ $or: [{ username }, { email }] });
    if (existing) {
      return next(conflict("Username or email already in use"));
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const deviceId = uuidv4();

    const user = await User.create({
      username,
      email,
      passwordHash,
      displayName,
      publicKey,
      encryptedPrivateKey,
      keyIv,
      devices: [{ deviceId, deviceName, userAgent: ua, ip, lastSeen: new Date(), trustedAt: new Date() }],
    });

    const { accessToken, refreshToken } = await createSession({
      userId: uid(user),
      username: user.username,
      deviceId,
      deviceName,
      userAgent: ua,
      ip,
    });

    await auditLog({ userId: uid(user), event: "account_created", ip, userAgent: ua });

    sendSuccess(res, {
      user: { id: uid(user), username: user.username, displayName: user.displayName, publicKey: user.publicKey },
      tokens: { accessToken, refreshToken },
      deviceId,
    }, 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { username, password, totpCode, deviceId: incomingDeviceId, deviceName } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    const user = await User.findOne({ $or: [{ username }, { email: username }] })
      .select("+passwordHash +twoFactorEnabled +twoFactorSecret +loginAttempts +lockUntil +backupCodes +devices");

    if (!user) {
      await auditLog({ event: "login_failure", ip, userAgent: ua, metadata: { username } });
      return next(createApiError(401, "Invalid username or password"));
    }

    if (user.isLocked()) {
      await auditLog({ userId: uid(user), event: "login_locked", ip, userAgent: ua, severity: "high" });
      return next(createApiError(423, "Account is temporarily locked due to too many failed attempts"));
    }

    const passwordValid = await user.comparePassword(password);
    if (!passwordValid) {
      user.loginAttempts += 1;
      if (user.loginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.loginAttempts = 0;
      }
      await user.save();
      await auditLog({ userId: uid(user), event: "login_failure", ip, userAgent: ua });
      return next(createApiError(401, "Invalid username or password"));
    }

    if (user.twoFactorEnabled) {
      if (!totpCode) {
        return next(createApiError(403, "2FA code required", { requires2FA: true }));
      }

      const isBackupCode = totpCode.length !== 6;
      if (isBackupCode) {
        const { valid, index } = await verifyBackupCode(totpCode, user.backupCodes);
        if (!valid) return next(createApiError(401, "Invalid backup code"));
        user.backupCodes.splice(index, 1);
        await user.save();
      } else {
        const totpValid = verifyTOTP(totpCode, user.twoFactorSecret!);
        if (!totpValid) {
          await auditLog({ userId: uid(user), event: "login_failure", ip, userAgent: ua, metadata: { reason: "invalid_totp" } });
          return next(createApiError(401, "Invalid 2FA code"));
        }
      }
      await auditLog({ userId: uid(user), event: "twofa_used", ip, userAgent: ua });
    }

    user.loginAttempts = 0;
    user.lockUntil = undefined;
    user.isOnline = true;
    user.lastSeen = new Date();

    const deviceId = incomingDeviceId || uuidv4();
    const existingDevice = user.devices.find(d => d.deviceId === deviceId);
    if (!existingDevice) {
      user.devices.push({ deviceId, deviceName: deviceName || "Unknown Device", userAgent: ua, ip, lastSeen: new Date(), trustedAt: new Date() });
      await auditLog({ userId: uid(user), event: "device_added", ip, userAgent: ua, metadata: { deviceId } });
    } else {
      existingDevice.lastSeen = new Date();
      existingDevice.ip = ip;
    }

    await user.save();

    const { accessToken, refreshToken } = await createSession({
      userId: uid(user),
      username: user.username,
      deviceId,
      deviceName: deviceName || existingDevice?.deviceName || "Unknown Device",
      userAgent: ua,
      ip,
    });

    await auditLog({ userId: uid(user), event: "login_success", ip, userAgent: ua, metadata: { deviceId } });

    sendSuccess(res, {
      user: { id: uid(user), username: user.username, displayName: user.displayName, publicKey: user.publicKey },
      tokens: { accessToken, refreshToken },
      deviceId,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken: token } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch {
      return next(createApiError(401, "Invalid or expired refresh token"));
    }

    const result = await rotateRefreshToken(token);
    if (!result) {
      await auditLog({ userId: decoded.sub, event: "suspicious_activity", ip, userAgent: ua, metadata: { reason: "token_reuse" }, severity: "high" });
      await revokeAllSessions(decoded.sub);
      return next(createApiError(401, "Refresh token reuse detected — all sessions have been revoked"));
    }

    await auditLog({ userId: decoded.sub, event: "token_refresh", ip, userAgent: ua });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

// export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
//   try {
//     const { refreshToken: token } = req.body;
//     const ip = getClientIp(req);
//     const ua = req.headers["user-agent"] || "unknown";

//     if (token) await revokeSession(token);
//     if (req.user) {
//       await User.findByIdAndUpdate(req.user.id, { isOnline: false, lastSeen: new Date() });
//       await auditLog({ userId: req.user.id, event: "logout", ip, userAgent: ua });
//     }

//     sendSuccess(res, { message: "Logged out successfully" });
//   } catch (err) {
//     next(err);
//   }
// }

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken: token } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    // Blacklist the current access token so it can't be reused after logout
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      const accessToken = authHeader.slice(7);
      const accessTokenTTL = 15 * 60; // 15 minutes in seconds — matches JWT_ACCESS_EXPIRES
      await blacklistToken(accessToken, accessTokenTTL);
    }

    if (token) await revokeSession(token);
    if (req.user) {
      await User.findByIdAndUpdate(req.user.id, { isOnline: false, lastSeen: new Date() });
      await auditLog({ userId: req.user.id, event: "logout", ip, userAgent: ua });
    }

    sendSuccess(res, { message: "Logged out successfully" });
  } catch (err) {
    next(err);
  }
}

// export async function logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
//   try {
//     const ip = getClientIp(req);
//     const ua = req.headers["user-agent"] || "unknown";
//     await revokeAllSessions(req.user!.id);
//     await User.findByIdAndUpdate(req.user!.id, { isOnline: false, lastSeen: new Date() });
//     await auditLog({ userId: req.user!.id, event: "session_revoked", ip, userAgent: ua, metadata: { all: true } });
//     sendSuccess(res, { message: "All sessions revoked" });
//   } catch (err) {
//     next(err);
//   }
// }

export async function logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    // Blacklist the current access token immediately
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      const accessToken = authHeader.slice(7);
      const accessTokenTTL = 15 * 60;
      await blacklistToken(accessToken, accessTokenTTL);
    }

    await revokeAllSessions(req.user!.id);
    await User.findByIdAndUpdate(req.user!.id, { isOnline: false, lastSeen: new Date() });
    await auditLog({ userId: req.user!.id, event: "session_revoked", ip, userAgent: ua, metadata: { all: true } });
    sendSuccess(res, { message: "All sessions revoked" });
  } catch (err) {
    next(err);
  }
}
export async function initiate2FA(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { password } = req.body;
    const user = await User.findById(req.user!.id).select("+passwordHash +twoFactorEnabled");
    if (!user) return next(notFound("User"));

    if (user.twoFactorEnabled) return next(conflict("2FA is already enabled"));

    const valid = await user.comparePassword(password);
    if (!valid) return next(createApiError(401, "Incorrect password"));

    const setup = await setup2FA(user.username);
    sendSuccess(res, { secret: setup.secret, qrCode: setup.qrCodeDataUrl, otpauthUrl: setup.otpauthUrl });
  } catch (err) {
    next(err);
  }
}

export async function confirm2FA(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { totpCode, secret } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    const valid = verifyTOTP(totpCode, secret);
    if (!valid) return next(badRequest("Invalid TOTP code — please try again"));

    const rawBackupCodes = generateBackupCodes(10);
    const hashedCodes = await hashBackupCodes(rawBackupCodes);

    await User.findByIdAndUpdate(req.user!.id, {
      twoFactorEnabled: true,
      twoFactorSecret: secret,
      backupCodes: hashedCodes,
    });

    await auditLog({ userId: req.user!.id, event: "twofa_enabled", ip, userAgent: ua });
    sendSuccess(res, { backupCodes: rawBackupCodes, message: "2FA enabled successfully — save your backup codes securely" });
  } catch (err) {
    next(err);
  }
}

export async function disable2FA(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { password, totpCode } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    const user = await User.findById(req.user!.id).select("+passwordHash +twoFactorEnabled +twoFactorSecret");
    if (!user) return next(notFound("User"));
    if (!user.twoFactorEnabled) return next(badRequest("2FA is not enabled"));

    const passwordValid = await user.comparePassword(password);
    if (!passwordValid) return next(createApiError(401, "Incorrect password"));

    const totpValid = verifyTOTP(totpCode, user.twoFactorSecret!);
    if (!totpValid) return next(badRequest("Invalid TOTP code"));

    await User.findByIdAndUpdate(req.user!.id, {
      twoFactorEnabled: false,
      $unset: { twoFactorSecret: 1, backupCodes: 1 },
    });

    await auditLog({ userId: req.user!.id, event: "twofa_disabled", ip, userAgent: ua, severity: "medium" });
    sendSuccess(res, { message: "2FA disabled successfully" });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";

    const user = await User.findById(req.user!.id).select("+passwordHash");
    if (!user) return next(notFound("User"));

    const valid = await user.comparePassword(currentPassword);
    if (!valid) return next(createApiError(401, "Current password is incorrect"));

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    await user.save();

    await revokeAllSessions(req.user!.id);
    await auditLog({ userId: req.user!.id, event: "password_change", ip, userAgent: ua, severity: "medium" });

    sendSuccess(res, { message: "Password changed — all other sessions have been revoked" });
  } catch (err) {
    next(err);
  }
}

export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await User.findById(req.user!.id).select("-__v");
    if (!user) return next(notFound("User"));
    sendSuccess(res, user);
  } catch (err) {
    next(err);
  }
}

export async function getSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { Session } = await import("../models/Session");
    const sessions = await Session.find({ userId: req.user!.id, isValid: true }).sort({ createdAt: -1 });
    sendSuccess(res, sessions);
  } catch (err) {
    next(err);
  }
}

export async function googleCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = req.user as unknown as IUser;
    if (!user) return next(createApiError(401, "Google authentication failed"));

    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "unknown";
    const deviceId = uuidv4();

    const { accessToken, refreshToken } = await createSession({
      userId: uid(user),
      username: user.username,
      deviceId,
      deviceName: "Google OAuth",
      userAgent: ua,
      ip,
    });

    await auditLog({
      userId: uid(user),
      event: "login_success",
      ip,
      userAgent: ua,
      metadata: { provider: "google" },
    });

    const needsKeySetup = !user.publicKey;

    const params = new URLSearchParams({
      accessToken,
      refreshToken,
      deviceId,
      userId: uid(user),
      username: user.username,
      needsKeySetup: needsKeySetup ? "true" : "false",
    });

    res.redirect(`http://localhost:3000/auth/callback?${params.toString()}`);
  } catch (err) {
    next(err);
  }
}
