import { Server as SocketServer } from "socket.io";
import { AuthenticatedSocket } from "./auth.socket";
import { User } from "../models/User";
import { logger } from "../lib/logger";

const onlineUsers = new Map<string, Set<string>>();

export function registerPresenceHandlers(io: SocketServer, socket: AuthenticatedSocket): void {
  const { userId } = socket;

  /**
   * Mark user as online when they connect.
   */
  async function handleConnect(): Promise<void> {
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId)!.add(socket.id);

    await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() });

    socket.broadcast.emit("presence:online", { userId, lastSeen: new Date() });
    logger.info({ userId, socketId: socket.id }, "User connected");
  }

  handleConnect().catch((err) => logger.error({ err }, "Presence connect error"));

  /**
   * Mark user as offline when all sockets disconnect.
   */
  socket.on("disconnect", async (reason) => {
    const userSockets = onlineUsers.get(userId);
    if (userSockets) {
      userSockets.delete(socket.id);

      if (userSockets.size === 0) {
        onlineUsers.delete(userId);
        const lastSeen = new Date();
        await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen });
        socket.broadcast.emit("presence:offline", { userId, lastSeen });
        logger.info({ userId, reason }, "User went offline");
      }
    }
  });

  /**
   * Allow clients to query who is currently online.
   */
  socket.on("presence:get_online", () => {
    socket.emit("presence:online_list", { onlineUserIds: Array.from(onlineUsers.keys()) });
  });

  /**
   * Manual heartbeat / keepalive.
   */
  socket.on("presence:ping", async () => {
    await User.findByIdAndUpdate(userId, { lastSeen: new Date() });
    socket.emit("presence:pong", { timestamp: Date.now() });
  });
}

/**
 * Get the count of unique online users.
 */
export function getOnlineCount(): number {
  return onlineUsers.size;
}
