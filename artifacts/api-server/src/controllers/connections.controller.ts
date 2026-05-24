import { Request, Response, NextFunction } from "express";
import { InviteCode } from "../models/InviteCode";
import { Chat } from "../models/Chat";
import { badRequest } from "../utils/errors";
import { sendSuccess } from "../utils/response";
import { getSocketServer } from "../sockets";
import { logger } from "../lib/logger";

const CODE_TTL_MINUTES = 10;

function generateSixDigitCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function generateInviteCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const myId = req.user!.id;

    // Invalidate old unused codes from this user
    await InviteCode.updateMany({ createdBy: myId, isUsed: false }, { isUsed: true });

    // Generate a unique active code
    let code: string = "";
    let attempts = 0;
    while (attempts < 10) {
      const candidate = generateSixDigitCode();
      const conflict = await InviteCode.exists({
        code: candidate,
        isUsed: false,
        expiresAt: { $gt: new Date() },
      });
      if (!conflict) { code = candidate; break; }
      attempts++;
    }

    if (!code) {
      return next(badRequest("Failed to generate a unique code, please try again"));
    }

    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);
    const invite = await InviteCode.create({ code, createdBy: myId, expiresAt });

    logger.info({ userId: myId, code }, "Invite code generated");
    sendSuccess(res, { code: invite.code, expiresAt: invite.expiresAt }, 201);
  } catch (err) {
    next(err);
  }
}

export async function connectWithCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const myId = req.user!.id;
    const { code } = req.body as { code: string };

    if (!code || !/^\d{6}$/.test(String(code))) {
      return next(badRequest("Code must be exactly 6 digits"));
    }

    const invite = await InviteCode.findOne({
      code: String(code),
      isUsed: false,
      expiresAt: { $gt: new Date() },
    });

    if (!invite) {
      return next(badRequest("Code is invalid, already used, or has expired"));
    }

    const otherId = invite.createdBy.toString();

    if (otherId === myId) {
      return next(badRequest("You cannot connect using your own code"));
    }

    // Check if chat already exists
    const existingChat = await Chat.findOne({
      type: "direct",
      "participants.userId": { $all: [myId, otherId] },
      $expr: { $eq: [{ $size: "$participants" }, 2] },
    }).populate("participants.userId", "username displayName avatar isOnline lastSeen publicKey");

    if (existingChat) {
      invite.isUsed = true;
      invite.usedBy = invite.createdBy; // reuse field
      invite.usedAt = new Date();
      invite.chatId = existingChat._id;
      await invite.save();
      sendSuccess(res, { chat: existingChat, alreadyConnected: true });
      return;
    }

    // Create a new direct chat
    const chat = await Chat.create({
      type: "direct",
      participants: [
        { userId: myId,    encryptedSessionKey: "pending", joinedAt: new Date(), isAdmin: false },
        { userId: otherId, encryptedSessionKey: "pending", joinedAt: new Date(), isAdmin: true },
      ],
      createdBy: otherId,
      lastActivity: new Date(),
    });

    invite.isUsed = true;
    invite.usedBy = myId as any;
    invite.usedAt = new Date();
    invite.chatId = chat._id;
    await invite.save();

    const populated = await Chat.findById(chat._id)
      .populate("participants.userId", "username displayName avatar isOnline lastSeen publicKey");

    // Notify both users via socket so their sidebars update in real time
    const io = getSocketServer();
    if (io) {
      io.to(`user:${myId}`).emit("chat:new", { chat: populated });
      io.to(`user:${otherId}`).emit("chat:new", { chat: populated });
    }

    logger.info({ myId, otherId, chatId: chat._id }, "Connection established via invite code");
    sendSuccess(res, { chat: populated, alreadyConnected: false }, 201);
  } catch (err) {
    next(err);
  }
}
