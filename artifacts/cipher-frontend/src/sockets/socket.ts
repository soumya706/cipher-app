import { io, type Socket } from "socket.io-client";

let _socket: Socket | null = null;

function getSocket(): Socket {
  if (!_socket) {
    _socket = io({
      path: "/api/socket.io",
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
    });

    _socket.on("connect", () => {
      console.info("[Socket] Connected to Cipher server");
    });

    _socket.on("disconnect", (reason) => {
      console.info("[Socket] Disconnected:", reason);
    });

    _socket.on("connect_error", (err) => {
      console.warn("[Socket] Connection error:", err.message);
    });
  }

  return _socket;
}

export function connectSocket(token: string): void {
  const s = getSocket();
  s.auth = { token };
  if (!s.connected) {
    s.connect();
  }
}

export function disconnectSocket(): void {
  if (_socket?.connected) {
    _socket.disconnect();
  }
}

export function getConnectedSocket(): Socket {
  return getSocket();
}
