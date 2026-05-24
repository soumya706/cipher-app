import { z } from "zod";

export const registerSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9_]+$/, "Username may only contain lowercase letters, numbers, and underscores"),
  email: z.string().email(),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number")
    .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character"),
  displayName: z.string().min(1).max(50),
  publicKey: z.string().min(1, "RSA public key is required"),
  encryptedPrivateKey: z.string().min(1, "Encrypted private key is required"),
  keyIv: z.string().min(1),
  deviceName: z.string().min(1).max(100).optional().default("Unknown Device"),
});

export const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  totpCode: z.string().optional(),
  deviceId: z.string().optional(),
  deviceName: z.string().max(100).optional().default("Unknown Device"),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const setup2FASchema = z.object({
  password: z.string().min(1, "Current password is required to enable 2FA"),
});

export const verify2FASchema = z.object({
  totpCode: z.string().length(6).regex(/^\d+$/, "TOTP code must be 6 digits"),
  secret: z.string().min(1),
});

export const disable2FASchema = z.object({
  password: z.string().min(1),
  totpCode: z.string().length(6).regex(/^\d+$/),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, "Must contain uppercase")
    .regex(/[0-9]/, "Must contain a number")
    .regex(/[^A-Za-z0-9]/, "Must contain a special character"),
});
