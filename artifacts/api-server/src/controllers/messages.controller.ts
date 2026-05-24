import { Request, Response, NextFunction } from "express";
import { Message } from "../models/Message";
import { Chat } from "../models/Chat";
import { notFound, badRequest, forbidden } from "../utils/errors";
import { sendSuccess, sendPaginated } from "../utils/response";
import { generateMessageHash, verifyMessageIntegrity } from "../services/integrity.service";
import { generateNonce } from "../services/crypto.service";
import { auditLog } from "../services/audit.service";
import { logger } from "../lib/logger";

export async function sendMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { chatId, encryptedMessage, iv, messageHash, nonce, timestamp, replyTo, selfDestructSeconds } = req.body;
    const senderId = req.user!.id;
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
    const ua = req.headers["user-agent"] || "unknown";

    const chat = await Chat.findById(chatId);
    if (!chat) return next(notFound("Chat"));

    const isMember = chat.participants.some(
      (p) => p.userId.toString() === senderId && !p.leftAt
    );
    if (!isMember) return next(forbidden("You are not a member of this chat"));

    const integrityResult = verifyMessageIntegrity(
      { senderId, chatId, encryptedMessage, iv, timestamp, nonce },
      messageHash
    );

    if (!integrityResult.valid) {
      await auditLog({
        userId: senderId,
        event: "message_tampered",
        ip,
        userAgent: ua,
        metadata: { chatId, reason: integrityResult.reason },
        severity: "critical",
      });
      return next(badRequest(integrityResult.reason || "Message integrity verification failed"));
    }

    const receiverId = chat.type === "direct"
      ? chat.participants.find((p) => p.userId.toString() !== senderId)?.userId.toString()
      : undefined;

    let selfDestructAt: Date | undefined;
    if (selfDestructSeconds) {
      selfDestructAt = new Date(Date.now() + selfDestructSeconds * 1000);
    }

    const message = await Message.create({
      chatId,
      senderId,
      receiverId,
      encryptedMessage,
      iv,
      messageHash,
      nonce,
      timestamp: new Date(timestamp),
      replyTo: replyTo || undefined,
      selfDestructAt,
      status: "sent",
    });

    await Chat.findByIdAndUpdate(chatId, {
      lastMessage: message._id,
      lastActivity: new Date(),
    });

    sendSuccess(res, message, 201);
  } catch (err) {
    next(err);
  }
}

export async function getChatMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { chatId } = req.params;
    const myId = req.user!.id;
    const page = Math.max(1, Number(req.query["page"] || 1));
    const limit = Math.min(Number(req.query["limit"] || 50), 100);
    const before = req.query["before"] as string | undefined;
    const skip = (page - 1) * limit;

    const chat = await Chat.findById(chatId);
    if (!chat) return next(notFound("Chat"));

    const isMember = chat.participants.some((p) => p.userId.toString() === myId);
    if (!isMember) return next(forbidden("Not a member of this chat"));

    const filter: Record<string, unknown> = { chatId, isDeleted: false };
    if (before) filter["timestamp"] = { $lt: new Date(before) };

    const [messages, total] = await Promise.all([
      Message.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .populate("senderId", "username displayName avatar")
        .lean(),
      Message.countDocuments(filter),
    ]);

    await Message.updateMany(
      { chatId, receiverId: myId, status: { $ne: "read" } },
      { status: "read", $addToSet: { readReceipts: { userId: myId, readAt: new Date() } } }
    );

    sendPaginated(res, messages.reverse(), { total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function markChatRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { chatId } = req.params;
    const myId = req.user!.id;

    const chat = await Chat.findById(chatId);
    if (!chat) return next(notFound("Chat"));

    const isMember = chat.participants.some((p) => p.userId.toString() === myId);
    if (!isMember) return next(forbidden("Not a member of this chat"));

    await Message.updateMany(
      { chatId, senderId: { $ne: myId }, status: { $ne: "read" } },
      { status: "read", $addToSet: { readReceipts: { userId: myId, readAt: new Date() } } }
    );

    sendSuccess(res, { message: "Messages marked as read" });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { messageId } = req.params;
    const myId = req.user!.id;

    const message = await Message.findById(messageId).select("senderId isDeleted");
    if (!message) return next(notFound("Message"));
    if (message.senderId.toString() !== myId) return next(forbidden("Cannot delete another user's message"));
    if (message.isDeleted) {
      sendSuccess(res, { message: "Message already deleted" });
      return;
    }

    await Message.findByIdAndUpdate(messageId, {
      isDeleted: true,
      deletedAt: new Date(),
      encryptedMessage: "[deleted]",
      iv: "deleted",
      messageHash: "deleted",
    });

    sendSuccess(res, { message: "Message deleted" });
  } catch (err) {
    next(err);
  }
}

export async function verifyMessageHash(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { messageId } = req.params;
    const myId = req.user!.id;

    const message = await Message.findById(messageId).lean();
    if (!message) return next(notFound("Message"));

    const chat = await Chat.findById(message.chatId);
    if (!chat) return next(notFound("Chat"));

    const isMember = chat.participants.some((p) => p.userId.toString() === myId);
    if (!isMember) return next(forbidden("Not a member of this chat"));

    const expectedHash = generateMessageHash({
      senderId: message.senderId.toString(),
      chatId: message.chatId.toString(),
      encryptedMessage: message.encryptedMessage,
      iv: message.iv,
      timestamp: message.timestamp.getTime(),
      nonce: message.nonce,
    });

    const isIntact = expectedHash === message.messageHash;

    sendSuccess(res, {
      messageId,
      isIntact,
      storedHash: message.messageHash,
      computedHash: expectedHash,
    });
  } catch (err) {
    next(err);
  }
}
