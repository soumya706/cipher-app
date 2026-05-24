import mongoose from "mongoose";
import { logger } from "../lib/logger";

const MONGODB_URI = process.env["MONGODB_URI"] || "mongodb://localhost:27017/securechat";

let isConnected = false;

export async function connectDatabase(): Promise<void> {
  if (isConnected) return;

  try {
    await mongoose.connect(MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    isConnected = true;
    logger.info({ uri: MONGODB_URI.replace(/:\/\/.*@/, "://<redacted>@") }, "MongoDB connected");

    mongoose.connection.on("error", (err) => {
      logger.error({ err }, "MongoDB connection error");
      isConnected = false;
    });

    mongoose.connection.on("disconnected", () => {
      logger.warn("MongoDB disconnected — will attempt reconnect");
      isConnected = false;
    });
  } catch (err) {
    logger.error({ err }, "Failed to connect to MongoDB");
    throw err;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
  logger.info("MongoDB disconnected gracefully");
}
