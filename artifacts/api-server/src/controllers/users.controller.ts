import { Request, Response, NextFunction } from "express";
import { User } from "../models/User";
import { notFound } from "../utils/errors";
import { sendSuccess, sendPaginated } from "../utils/response";
import { getUserAuditLog } from "../services/audit.service";

export async function searchUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = String(req.query["q"] || "").trim();
    const limit = Math.min(Number(req.query["limit"] || 20), 50);

    if (!q || q.length < 2) {
      sendSuccess(res, []);
      return;
    }

    const users = await User.find({
      $or: [
        { username: { $regex: q, $options: "i" } },
        { displayName: { $regex: q, $options: "i" } },
      ],
      _id: { $ne: req.user!.id },
    })
      .select("username displayName publicKey isOnline lastSeen avatar")
      .limit(limit)
      .lean();

    sendSuccess(res, users);
  } catch (err) {
    next(err);
  }
}

export async function getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await User.findById(req.params["id"])
      .select("username displayName publicKey isOnline lastSeen avatar createdAt")
      .lean();
    if (!user) return next(notFound("User"));
    sendSuccess(res, user);
  } catch (err) {
    next(err);
  }
}

export async function getUserPublicKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await User.findOne({ username: req.params["username"] })
      .select("username publicKey")
      .lean();
    if (!user) return next(notFound("User"));
    sendSuccess(res, { username: user.username, publicKey: user.publicKey });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { displayName, avatar } = req.body;
    const updated = await User.findByIdAndUpdate(
      req.user!.id,
      { ...(displayName && { displayName }), ...(avatar && { avatar }) },
      { new: true, select: "username displayName avatar publicKey isOnline lastSeen" }
    );
    if (!updated) return next(notFound("User"));
    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
}

export async function getMyAuditLog(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const limit = Math.min(Number(req.query["limit"] || 50), 200);
    const logs = await getUserAuditLog(req.user!.id, limit);
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
}

export async function removeDevice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { deviceId } = req.params;
    const { auditLog } = await import("../services/audit.service");

    await User.findByIdAndUpdate(req.user!.id, {
      $pull: { devices: { deviceId } },
    });

    const { Session } = await import("../models/Session");
    await Session.updateMany({ userId: req.user!.id, deviceId }, { isValid: false });

    await auditLog({
      userId: req.user!.id,
      event: "device_removed",
      ip: (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown",
      userAgent: req.headers["user-agent"] || "unknown",
      metadata: { deviceId },
    });

    sendSuccess(res, { message: "Device removed and associated sessions revoked" });
  } catch (err) {
    next(err);
  }
}
