import { z } from "zod";

export const sendMessageSchema = z.object({
  chatId: z.string().min(1),
  encryptedMessage: z.string().min(1),
  iv: z.string().min(1),
  messageHash: z.string().min(1),
  nonce: z.string().min(64),
  timestamp: z.number().int().positive(),
  replyTo: z.string().optional(),
  selfDestructSeconds: z.number().int().min(1).max(604800).optional(),
});

export const createChatSchema = z.object({
  type: z.enum(["direct", "group"]),
  participantIds: z.array(z.string().min(1)).min(1).max(50),
  name: z.string().max(100).optional(),
  encryptedSessionKeys: z.record(z.string()),
});

export const messageQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.string().optional(),
});

export const keyExchangeSchema = z.object({
  recipientId: z.string().min(1),
  encryptedSessionKey: z.string().min(1),
});
