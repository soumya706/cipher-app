import speakeasy from "speakeasy";
import QRCode from "qrcode";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { BCRYPT_SALT_ROUNDS, OTP_WINDOW } from "../config/constants";

const APP_NAME = process.env["APP_NAME"] || "SecureChat";

export interface TwoFASetup {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
  backupCodes: string[];
}

/**
 * Generate a new TOTP secret and QR code for 2FA enrollment.
 */
export async function setup2FA(username: string): Promise<TwoFASetup> {
  const secret = speakeasy.generateSecret({
    name: `${APP_NAME}:${username}`,
    length: 32,
  });

  const otpauthUrl = secret.otpauth_url!;
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

  const backupCodes = generateBackupCodes(10);

  return {
    secret: secret.base32,
    otpauthUrl,
    qrCodeDataUrl,
    backupCodes,
  };
}

/**
 * Verify a TOTP token against a secret.
 */
export function verifyTOTP(token: string, secret: string): boolean {
  return speakeasy.totp.verify({
    secret,
    encoding: "base32",
    token,
    window: OTP_WINDOW,
  });
}

/**
 * Generate one-time backup codes for 2FA recovery.
 */
export function generateBackupCodes(count: number = 10): string[] {
  return Array.from({ length: count }, () =>
    crypto.randomBytes(5).toString("hex").toUpperCase()
  );
}

/**
 * Hash backup codes for storage (each is bcrypt-hashed individually).
 */
export async function hashBackupCodes(codes: string[]): Promise<string[]> {
  return Promise.all(codes.map((c) => bcrypt.hash(c, BCRYPT_SALT_ROUNDS)));
}

/**
 * Verify and consume a backup code — returns true and the index if valid.
 * The consumed code should be removed from the stored list.
 */
export async function verifyBackupCode(
  inputCode: string,
  hashedCodes: string[]
): Promise<{ valid: boolean; index: number }> {
  for (let i = 0; i < hashedCodes.length; i++) {
    const match = await bcrypt.compare(inputCode.toUpperCase(), hashedCodes[i]!);
    if (match) return { valid: true, index: i };
  }
  return { valid: false, index: -1 };
}
