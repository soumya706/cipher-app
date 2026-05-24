import { Server as HttpServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import { ALLOWED_ORIGINS, IS_PRODUCTION } from "../config/constants";
import { socketAuthMiddleware, AuthenticatedSocket } from "./auth.socket";
import { registerChatHandlers } from "./chat.socket";
import { registerPresenceHandlers } from "./presence.socket";
import { logger } from "../lib/logger";

let _io: SocketServer | null = null;

export function createSocketServer(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    path: "/api/socket.io",
    cors: {
      origin: IS_PRODUCTION ? ALLOWED_ORIGINS : "*",
      methods: ["GET", "POST"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
    pingTimeout: 60_000,
    pingInterval: 25_000,
    maxHttpBufferSize: 1e6,
  });

  _io = io;

  io.use(socketAuthMiddleware);

  io.on("connection", (socket) => {
    const authSocket = socket as AuthenticatedSocket;
    logger.info({ userId: authSocket.userId, socketId: socket.id }, "Socket connected");

    // Each user joins their personal room so controllers can target them by userId
    socket.join(`user:${authSocket.userId}`);

    registerPresenceHandlers(io, authSocket);
    registerChatHandlers(io, authSocket);

    socket.on("error", (err) => {
      logger.error({ err, userId: authSocket.userId }, "Socket error");
    });
  });

  logger.info("Socket.IO server initialized");
  return io;
}

export function getSocketServer(): SocketServer | null {
  return _io;
}
