import { computeHMAC, verifyHMAC, sha256 } from "./crypto.service";
import { NONCE_TTL_MS } from "../config/constants";
import { logger } from "../lib/logger";

const INTEGRITY_SECRET = process.env["INTEGRITY_SECRET"] || "change-me-integrity-secret-32-chars!";

const usedNonces = new Map<string, number>();

setInterval(() => {
  const now = Date.now();
  for (const [nonce, ts] of usedNonces.entries()) {
    if (now - ts > NONCE_TTL_MS * 2) {
      usedNonces.delete(nonce);
    }
  }
}, 60_000);

export interface MessageIntegrityPayload {
  senderId: string;
  chatId: string;
  encryptedMessage: string;
  iv: string;
  timestamp: number;
  nonce: string;
}

/**
 * Generate a message hash for integrity verification.
 * The hash is an HMAC-SHA256 over all critical message fields.
 * This detects any tampering with the message payload.
 */
export function generateMessageHash(payload: MessageIntegrityPayload): string {
  const canonical = [
    payload.senderId,
    payload.chatId,
    payload.encryptedMessage,
    payload.iv,
    payload.timestamp.toString(),
    payload.nonce,
  ].join("|");

  return computeHMAC(canonical, INTEGRITY_SECRET);
}

/**
 * Verify message integrity — checks HMAC and prevents replay attacks.
 * Returns an object describing what passed or failed.
 */
export function verifyMessageIntegrity(
  payload: MessageIntegrityPayload,
  receivedHash: string
): { valid: boolean; reason?: string } {
  const now = Date.now();
  const messageAge = now - payload.timestamp;

  if (messageAge > NONCE_TTL_MS) {
    logger.warn({ nonce: payload.nonce, ageMs: messageAge }, "Message replay attack detected: timestamp expired");
    return { valid: false, reason: "Message timestamp expired — possible replay attack" };
  }

  if (payload.timestamp > now + 30_000) {
    logger.warn({ nonce: payload.nonce }, "Message from the future detected");
    return { valid: false, reason: "Message timestamp is in the future" };
  }

  if (usedNonces.has(payload.nonce)) {
    logger.warn({ nonce: payload.nonce }, "Duplicate nonce detected — replay attack prevented");
    return { valid: false, reason: "Duplicate nonce — replay attack prevented" };
  }

  const canonical = [
    payload.senderId,
    payload.chatId,
    payload.encryptedMessage,
    payload.iv,
    payload.timestamp.toString(),
    payload.nonce,
  ].join("|");

  const isValid = verifyHMAC(canonical, receivedHash, INTEGRITY_SECRET);

  if (!isValid) {
    logger.warn({ senderId: payload.senderId, chatId: payload.chatId }, "Message integrity check failed — possible tampering");
    return { valid: false, reason: "Message integrity verification failed — message may have been tampered with" };
  }

  usedNonces.set(payload.nonce, now);

  return { valid: true };
}

/**
 * Generate a content fingerprint (SHA-256) for a raw plaintext message.
 * Stored server-side to detect corruption without revealing content.
 */
export function fingerprintContent(content: string): string {
  return sha256(content);
}
