import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const TAG_LENGTH = 16;
const HMAC_ALGORITHM = "sha256";

/**
 * Generate a cryptographically secure random IV.
 */
export function generateIV(): string {
  return crypto.randomBytes(IV_LENGTH).toString("base64");
}

/**
 * Generate a secure random nonce for replay-attack prevention.
 */
export function generateNonce(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Derive a 256-bit AES key from a shared secret using HKDF.
 */
export function deriveKey(secret: string, salt: string): Buffer {
  const result = crypto.hkdfSync("sha256", Buffer.from(secret, "hex"), Buffer.from(salt, "hex"), Buffer.from("securechat-v1"), KEY_LENGTH);
  return Buffer.from(result);
}

/**
 * AES-256-GCM encrypt a plaintext string.
 * Returns { ciphertext, iv, tag } — all base64 encoded.
 */
export function encryptAES(plaintext: string, keyHex: string): { ciphertext: string; iv: string; tag: string } {
  const key = Buffer.from(keyHex, "hex");
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
  };
}

/**
 * AES-256-GCM decrypt a ciphertext.
 * Throws if authentication tag is invalid (tampered data).
 */
export function decryptAES(ciphertext: string, iv: string, tag: string, keyHex: string): string {
  const key = Buffer.from(keyHex, "hex");
  const ivBuf = Buffer.from(iv, "base64");
  const tagBuf = Buffer.from(tag, "base64");
  const encBuf = Buffer.from(ciphertext, "base64");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, ivBuf);
  decipher.setAuthTag(tagBuf);
  const decrypted = Buffer.concat([decipher.update(encBuf), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Compute HMAC-SHA256 of a message using a secret key.
 * Used for message integrity verification.
 */
export function computeHMAC(message: string, secret: string): string {
  return crypto.createHmac(HMAC_ALGORITHM, secret).update(message).digest("hex");
}

/**
 * Verify HMAC-SHA256 integrity in constant time (prevents timing attacks).
 */
export function verifyHMAC(message: string, expectedHmac: string, secret: string): boolean {
  const computed = computeHMAC(message, secret);
  try {
    return crypto.timingSafeEqual(Buffer.from(computed, "hex"), Buffer.from(expectedHmac, "hex"));
  } catch {
    return false;
  }
}

/**
 * Generate an RSA-4096 key pair for end-to-end encryption.
 * Returns PEM-encoded public and private keys.
 */
export function generateRSAKeyPair(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 4096,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { publicKey, privateKey };
}

/**
 * RSA-OAEP encrypt a plaintext (e.g. AES session key) with recipient's public key.
 */
export function rsaEncrypt(plaintext: string, publicKeyPem: string): string {
  const encrypted = crypto.publicEncrypt(
    { key: publicKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(plaintext, "utf8")
  );
  return encrypted.toString("base64");
}

/**
 * RSA-OAEP decrypt a ciphertext with the holder's private key.
 */
export function rsaDecrypt(ciphertext: string, privateKeyPem: string): string {
  const decrypted = crypto.privateDecrypt(
    { key: privateKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(ciphertext, "base64")
  );
  return decrypted.toString("utf8");
}

/**
 * Generate a secure AES session key (256-bit) as a hex string.
 */
export function generateSessionKey(): string {
  return crypto.randomBytes(KEY_LENGTH).toString("hex");
}

/**
 * SHA-256 hash of a string — used for message fingerprinting.
 */
export function sha256(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * Encrypt a private key with a user-derived password key for storage.
 */
export function encryptPrivateKey(privateKeyPem: string, password: string): { encrypted: string; iv: string; tag: string; salt: string } {
  const salt = crypto.randomBytes(32).toString("hex");
  const key = crypto.scryptSync(password, salt, KEY_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(privateKeyPem, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    salt,
  };
}

/**
 * Constant-time string comparison to prevent timing attacks.
 */
export function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}
