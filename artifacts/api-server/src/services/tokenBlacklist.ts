import redis from "../config/redis";

// Add token to blacklist with TTL matching token expiry
export async function blacklistToken(
  token: string,
  expiresInSeconds: number
): Promise<void> {
  await redis.set(`blacklist:${token}`, "1", "EX", expiresInSeconds);
}

// Check if token is blacklisted
export async function isTokenBlacklisted(token: string): Promise<boolean> {
  const result = await redis.get(`blacklist:${token}`);
  return result !== null;
}