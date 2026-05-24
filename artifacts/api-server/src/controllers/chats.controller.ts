import { Request, Response, NextFunction } from "express";
import { Chat } from "../models/Chat";
import { User, IUser } from "../models/User";
import { notFound, badRequest, forbidden } from "../utils/errors";
import { sendSuccess, sendPaginated } from "../utils/response";
import mongoose from "mongoose";

export async function createChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { type, participantIds, name, encryptedSessionKeys } = req.body;
    const myId = req.user!.id;

    const allIds = [...new Set([myId, ...participantIds])];

    if (type === "direct" && allIds.length !== 2) {
      return next(badRequest("Direct chats require exactly 2 participants"));
    }

    const users = await User.find({ _id: { $in: allIds } }).select("_id username publicKey").lean();
    if (users.length !== allIds.length) {
      return next(badRequest("One or more participants not found"));
    }

    if (type === "direct") {
      const existingChat = await Chat.findOne({
        type: "direct",
        "participants.userId": { $all: allIds },
        $expr: { $eq: [{ $size: "$participants" }, 2] },
      });
      if (existingChat) {
        sendSuccess(res, existingChat);
        return;
      }
    }

    const participants = allIds.map((id) => ({
      userId: new mongoose.Types.ObjectId(id),
      encryptedSessionKey: encryptedSessionKeys[id] || "",
      joinedAt: new Date(),
      isAdmin: id === myId,
    }));

    const chat = await Chat.create({
      type,
      name: type === "group" ? name : undefined,
      participants,
      createdBy: myId,
      lastActivity: new Date(),
    });

    const populated = await Chat.findById(chat._id)
      .populate("participants.userId", "username displayName avatar publicKey isOnline");

    sendSuccess(res, populated, 201);
  } catch (err) {
    next(err);
  }
}

export async function getMyChats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query["page"] || 1));
    const limit = Math.min(Number(req.query["limit"] || 20), 50);
    const skip = (page - 1) * limit;

    const myId = req.user!.id;

    const [chats, total] = await Promise.all([
      Chat.find({ "participants.userId": myId, "participants.leftAt": { $exists: false } })
        .sort({ lastActivity: -1 })
        .skip(skip)
        .limit(limit)
        .populate("participants.userId", "username displayName avatar isOnline lastSeen publicKey")
        .populate("lastMessage")
        .lean(),
      Chat.countDocuments({ "participants.userId": myId, "participants.leftAt": { $exists: false } }),
    ]);

    sendPaginated(res, chats, { total, page, limit });
  } catch (err) {
    next(err);
  }
}

export async function getChatById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const chat = await Chat.findById(req.params["chatId"])
      .populate("participants.userId", "username displayName avatar publicKey isOnline lastSeen")
      .lean();

    if (!chat) return next(notFound("Chat"));

    const myId = req.user!.id;
    const isMember = chat.participants.some((p) => p.userId.toString() === myId);
    if (!isMember) return next(forbidden("You are not a member of this chat"));

    sendSuccess(res, chat);
  } catch (err) {
    next(err);
  }
}

export async function leaveChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const myId = req.user!.id;
    const chat = await Chat.findById(req.params["chatId"]);
    if (!chat) return next(notFound("Chat"));

    if (chat.type === "direct") return next(badRequest("Cannot leave a direct chat"));

    const participant = chat.participants.find((p) => p.userId.toString() === myId);
    if (!participant) return next(forbidden("You are not a member of this chat"));

    participant.leftAt = new Date();
    await chat.save();

    sendSuccess(res, { message: "Left the chat" });
  } catch (err) {
    next(err);
  }
}

export async function getEncryptedSessionKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const myId = req.user!.id;
    const chat = await Chat.findById(req.params["chatId"]);
    if (!chat) return next(notFound("Chat"));

    const participant = chat.participants.find((p) => p.userId.toString() === myId);
    if (!participant) return next(forbidden("You are not a member of this chat"));

    sendSuccess(res, { encryptedSessionKey: participant.encryptedSessionKey });
  } catch (err) {
    next(err);
  }
}
