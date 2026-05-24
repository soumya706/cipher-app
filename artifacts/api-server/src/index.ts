import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import app from "./app";
import { logger } from "./lib/logger";
import { connectDatabase } from "./config/database";
import { createSocketServer } from "./sockets";
import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const port = Number(process.env["PORT"] ?? "5000");

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${process.env["PORT"]}"`);
}

async function start(): Promise<void> {
  await connectDatabase();

  // Load TLS certificates
  const credentials = {
    key: readFileSync(join(__dirname, "../certs/localhost-key.pem")),
    cert: readFileSync(join(__dirname, "../certs/localhost.pem")),
  };

  const httpServer = createServer(credentials, app);
  const io = createSocketServer(httpServer);

  httpServer.listen(port, () => {
    logger.info({ port }, "SecureChat API server listening");
    logger.info("Socket.IO real-time server ready");
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, "Shutdown signal received");
    const { disconnectDatabase } = await import("./config/database");
    await disconnectDatabase();
    io.close();
    httpServer.close(() => {
      logger.info("HTTP server closed");
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});