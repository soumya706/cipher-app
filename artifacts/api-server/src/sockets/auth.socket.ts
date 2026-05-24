import { Socket } from "socket.io";
import { verifyAccessToken } from "../services/token.service";
import { Session } from "../models/Session";
import { User } from "../models/User";
import { logger } from "../lib/logger";

export interface AuthenticatedSocket extends Socket {
  userId: string;
  username: string;
  deviceId: string;
}

/**
 * Socket.IO authentication middleware.
 * Validates the Bearer token from the socket handshake.
 * Attaches userId, username, and deviceId to the socket instance.
 */
export async function socketAuthMiddleware(socket: Socket, next: (err?: Error) => void): Promise<void> {
  try {
    const token = socket.handshake.auth["token"] as string | undefined
      || (socket.handshake.headers.authorization as string | undefined)?.replace("Bearer ", "");

    if (!token) {
      return next(new Error("Authentication token required"));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      return next(new Error("Invalid or expired token"));
    }

    const session = await Session.findOne({
      userId: payload.sub,
      deviceId: payload.deviceId,
      isValid: true,
    });

    if (!session) {
      return next(new Error("Session revoked or expired"));
    }

    const user = await User.findById(payload.sub).select("_id username isOnline");
    if (!user) {
      return next(new Error("User not found"));
    }

    (socket as AuthenticatedSocket).userId = payload.sub;
    (socket as AuthenticatedSocket).username = payload.username;
    (socket as AuthenticatedSocket).deviceId = payload.deviceId;

    next();
  } catch (err) {
    logger.error({ err }, "Socket auth error");
    next(new Error("Authentication failed"));
  }
}
