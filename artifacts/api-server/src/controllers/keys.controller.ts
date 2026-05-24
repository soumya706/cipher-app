import { Request, Response, NextFunction } from "express";
import { User } from "../models/User";
import { notFound } from "../utils/errors";
import { sendSuccess } from "../utils/response";
import { auditLog } from "../services/audit.service";
import { generateRSAKeyPair, generateSessionKey } from "../services/crypto.service";

/**
 * Get a user's public key for key exchange — allows clients to
 * encrypt AES session keys with the recipient's RSA public key.
 */
export async function getPublicKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await User.findById(req.params["userId"]).select("username publicKey").lean();
    if (!user) return next(notFound("User"));

    await auditLog({
      userId: req.user!.id,
      event: "key_exchange",
      ip: (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown",
      userAgent: req.headers["user-agent"] || "unknown",
      metadata: { targetUserId: req.params["userId"] },
    });

    sendSuccess(res, { userId: user._id, username: user.username, publicKey: user.publicKey });
  } catch (err) {
    next(err);
  }
}

/**
 * Get the authenticated user's encrypted private key.
 * Clients decrypt this locally using their password-derived key.
 */
export async function getMyEncryptedPrivateKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await User.findById(req.user!.id).select("+encryptedPrivateKey +keyIv").lean();
    if (!user) return next(notFound("User"));

    sendSuccess(res, {
      encryptedPrivateKey: user.encryptedPrivateKey,
      keyIv: user.keyIv,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Update the user's RSA key pair — used when rotating keys.
 * Requires re-encryption of all existing session keys.
 */
export async function updateKeyPair(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { publicKey, encryptedPrivateKey, keyIv } = req.body;

    await User.findByIdAndUpdate(req.user!.id, { publicKey, encryptedPrivateKey, keyIv });

    await auditLog({
      userId: req.user!.id,
      event: "key_exchange",
      ip: (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown",
      userAgent: req.headers["user-agent"] || "unknown",
      metadata: { action: "key_rotation" },
      severity: "medium",
    });

    sendSuccess(res, { message: "Key pair updated" });
  } catch (err) {
    next(err);
  }
}
