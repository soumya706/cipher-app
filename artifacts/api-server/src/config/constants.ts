export const NODE_ENV = process.env["NODE_ENV"] || "development";
export const IS_PRODUCTION = NODE_ENV === "production";

export const JWT_ACCESS_SECRET = process.env["JWT_ACCESS_SECRET"] || "change-me-access-secret-min-32-chars!!";
export const JWT_REFRESH_SECRET = process.env["JWT_REFRESH_SECRET"] || "change-me-refresh-secret-min-32-chars!";
export const JWT_ACCESS_EXPIRES = process.env["JWT_ACCESS_EXPIRES"] || "15m";
export const JWT_REFRESH_EXPIRES = process.env["JWT_REFRESH_EXPIRES"] || "7d";

export const BCRYPT_SALT_ROUNDS = 12;

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const RATE_LIMIT_MAX = IS_PRODUCTION ? 100 : 10_000;
export const AUTH_RATE_LIMIT_MAX = IS_PRODUCTION ? 10 : 1_000;

export const MAX_MESSAGE_LENGTH = 10_000;
export const MAX_DISPLAY_NAME_LENGTH = 50;

export const NONCE_TTL_MS = 5 * 60 * 1000;

export const SELF_DESTRUCT_MAX_SECONDS = 7 * 24 * 60 * 60;

export const OTP_WINDOW = 1;

export const ALLOWED_ORIGINS: string[] = (process.env["ALLOWED_ORIGINS"] || "http://localhost:3000").split(",");
