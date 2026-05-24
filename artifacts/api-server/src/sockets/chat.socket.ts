import { Server as SocketServer } from "socket.io";
import { AuthenticatedSocket } from "./auth.socket";
import { Chat } from "../models/Chat";
import { Message } from "../models/Message";
import { User } from "../models/User";
import { verifyMessageIntegrity } from "../services/integrity.service";
import { generateNonce } from "../services/crypto.service";
import { auditLog } from "../services/audit.service";
import { logger } from "../lib/logger";

const typingUsers = new Map<string, Map<string, ReturnType<typeof setTimeout>>>();

export function registerChatHandlers(io: SocketServer, socket: AuthenticatedSocket): void {
  const { userId, username } = socket;

  /**
   * Join a chat room after verifying membership.
   */
  socket.on("chat:join", async (chatId: string) => {
    try {
      const chat = await Chat.findById(chatId);
      if (!chat) {
        socket.emit("error", { message: "Chat not found" });
        return;
      }

      const isMember = chat.participants.some(
        (p) => p.userId.toString() === userId && !p.leftAt
      );

      if (!isMember) {
        socket.emit("error", { message: "Not a member of this chat" });
        return;
      }

      await socket.join(`chat:${chatId}`);
      socket.emit("chat:joined", { chatId });
      logger.info({ userId, chatId }, "User joined chat room");
    } catch (err) {
      logger.error({ err, userId, chatId }, "Error joining chat");
      socket.emit("error", { message: "Failed to join chat" });
    }
  });

  /**
   * Leave a chat room.
   */
  socket.on("chat:leave", (chatId: string) => {
    socket.leave(`chat:${chatId}`);
    socket.emit("chat:left", { chatId });
  });

  /**
   * Send an encrypted message over the socket.
   * Verifies integrity before broadcasting.
   */
  socket.on("message:send", async (payload: {
    chatId: string;
    encryptedMessage: string;
    iv: string;
    messageHash: string;
    nonce: string;
    timestamp: number;
    replyTo?: string;
    selfDestructSeconds?: number;
  }) => {
    try {
      const { chatId, encryptedMessage, iv, messageHash, nonce, timestamp, replyTo, selfDestructSeconds } = payload;

      const chat = await Chat.findById(chatId);
      if (!chat) {
        socket.emit("error", { message: "Chat not found" });
        return;
      }

      const isMember = chat.participants.some(
        (p) => p.userId.toString() === userId && !p.leftAt
      );
      if (!isMember) {
        socket.emit("error", { message: "Not a member of this chat" });
        return;
      }

      const integrityResult = verifyMessageIntegrity(
        { senderId: userId, chatId, encryptedMessage, iv, timestamp, nonce },
        messageHash
      );

      if (!integrityResult.valid) {
        await auditLog({
          userId,
          event: "message_tampered",
          ip: socket.handshake.address,
          userAgent: socket.handshake.headers["user-agent"] || "unknown",
          metadata: { chatId, reason: integrityResult.reason },
          severity: "critical",
        });
        socket.emit("message:rejected", { reason: integrityResult.reason });
        return;
      }

      const receiverId = chat.type === "direct"
        ? chat.participants.find((p) => p.userId.toString() !== userId)?.userId.toString()
        : undefined;

      let selfDestructAt: Date | undefined;
      if (selfDestructSeconds) {
        selfDestructAt = new Date(Date.now() + selfDestructSeconds * 1000);
      }

      const message = await Message.create({
        chatId,
        senderId: userId,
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

      const messageData = {
        _id: message._id,
        chatId,
        senderId: userId,
        senderUsername: username,
        encryptedMessage,
        iv,
        messageHash,
        nonce,
        timestamp,
        replyTo,
        selfDestructAt,
        status: "sent",
        createdAt: message.createdAt,
      };

      // Broadcast to chat room (covers members who have the chat open)
      io.to(`chat:${chatId}`).emit("message:received", messageData);

      // Also push directly to the receiver's personal room so they get
      // the update even when they haven't joined the chat room yet
      if (receiverId) {
        io.to(`user:${receiverId}`).emit("message:received", messageData);
      }

      socket.emit("message:sent", { messageId: message._id, chatId, timestamp });

      logger.info({ userId, chatId, messageId: message._id }, "Message delivered via socket");
    } catch (err) {
      logger.error({ err, userId }, "Error sending message via socket");
      socket.emit("error", { message: "Failed to send message" });
    }
  });

  /**
   * Typing indicator — broadcast to other chat members.
   */
  socket.on("typing:start", (chatId: string) => {
    if (!typingUsers.has(chatId)) {
      typingUsers.set(chatId, new Map());
    }

    const chatTypers = typingUsers.get(chatId)!;

    if (chatTypers.has(userId)) {
      clearTimeout(chatTypers.get(userId)!);
    }

    socket.to(`chat:${chatId}`).emit("typing:started", { userId, username, chatId });

    const timeout = setTimeout(() => {
      chatTypers.delete(userId);
      socket.to(`chat:${chatId}`).emit("typing:stopped", { userId, chatId });
    }, 5000);

    chatTypers.set(userId, timeout);
  });

  socket.on("typing:stop", (chatId: string) => {
    const chatTypers = typingUsers.get(chatId);
    if (chatTypers?.has(userId)) {
      clearTimeout(chatTypers.get(userId)!);
      chatTypers.delete(userId);
    }
    socket.to(`chat:${chatId}`).emit("typing:stopped", { userId, chatId });
  });

  /**
   * Mark messages as read and notify the sender.
   */
  socket.on("message:read", async (payload: { chatId: string; messageIds: string[] }) => {
    try {
      const { chatId, messageIds } = payload;

      await Message.updateMany(
        { _id: { $in: messageIds }, chatId, status: { $ne: "read" } },
        { status: "read", $addToSet: { readReceipts: { userId, readAt: new Date() } } }
      );

      socket.to(`chat:${chatId}`).emit("message:read_receipt", {
        chatId,
        messageIds,
        readBy: userId,
        readAt: new Date(),
      });
    } catch (err) {
      logger.error({ err, userId }, "Error marking messages as read");
    }
  });
}
