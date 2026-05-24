// import { Request, Response, NextFunction } from "express";
// import { verifyAccessToken, JWTPayload } from "../services/token.service";
// import { User } from "../models/User";
// import { Session } from "../models/Session";
// import { createApiError } from "../utils/errors";

// declare global {
//   namespace Express {
//     interface Request {
//       user?: {
//         id: string;
//         username: string;
//         deviceId: string;
//         sessionId: string;
//       };
//     }
//   }
// }

// /**
//  * Authenticate requests via Bearer JWT access token.
//  * Validates the token, checks the session is still valid,
//  * and attaches the user context to req.user.
//  */
// export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
//   const authHeader = req.headers.authorization;

//   if (!authHeader?.startsWith("Bearer ")) {
//     return next(createApiError(401, "Missing or malformed Authorization header"));
//   }

//   const token = authHeader.slice(7);

//   let payload: JWTPayload;
//   try {
//     payload = verifyAccessToken(token);
//   } catch (err: unknown) {
//     const message = err instanceof Error && err.name === "TokenExpiredError"
//       ? "Access token expired"
//       : "Invalid access token";
//     return next(createApiError(401, message));
//   }

//   const session = await Session.findOne({
//     userId: payload.sub,
//     deviceId: payload.deviceId,
//     isValid: true,
//   });

//   if (!session) {
//     return next(createApiError(401, "Session has been revoked or expired"));
//   }

//   const user = await User.findById(payload.sub).select("_id username isVerified");
//   if (!user) {
//     return next(createApiError(401, "User not found"));
//   }

//   req.user = {
//     id: payload.sub,
//     username: payload.username,
//     deviceId: payload.deviceId,
//     sessionId: payload.sessionId,
//   };

//   next();
// }

// /**
//  * Optional auth — attaches user if token is valid, but doesn't block unauthenticated requests.
//  */
// export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
//   const authHeader = req.headers.authorization;
//   if (!authHeader?.startsWith("Bearer ")) return next();

//   try {
//     const token = authHeader.slice(7);
//     const payload = verifyAccessToken(token);
//     req.user = {
//       id: payload.sub,
//       username: payload.username,
//       deviceId: payload.deviceId,
//       sessionId: payload.sessionId,
//     };
//   } catch {
//     // Silently ignore invalid tokens in optional auth
//   }

//   next();
// }


import { Request, Response, NextFunction } from "express";
import { verifyAccessToken, JWTPayload } from "../services/token.service";
import { User } from "../models/User";
import { Session } from "../models/Session";
import { createApiError } from "../utils/errors";
import { isTokenBlacklisted } from "../services/tokenBlacklist";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        username: string;
        deviceId: string;
        sessionId: string;
      };
    }
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return next(createApiError(401, "Missing or malformed Authorization header"));
  }

  const token = authHeader.slice(7);

  // Check if token has been blacklisted (e.g. after logout)
  if (await isTokenBlacklisted(token)) {
    return next(createApiError(401, "Token has been revoked"));
  }

  let payload: JWTPayload;
  try {
    payload = verifyAccessToken(token);
  } catch (err: unknown) {
    const message = err instanceof Error && err.name === "TokenExpiredError"
      ? "Access token expired"
      : "Invalid access token";
    return next(createApiError(401, message));
  }

  const session = await Session.findOne({
    userId: payload.sub,
    deviceId: payload.deviceId,
    isValid: true,
  });

  if (!session) {
    return next(createApiError(401, "Session has been revoked or expired"));
  }

  const user = await User.findById(payload.sub).select("_id username isVerified");
  if (!user) {
    return next(createApiError(401, "User not found"));
  }

  req.user = {
    id: payload.sub,
    username: payload.username,
    deviceId: payload.deviceId,
    sessionId: payload.sessionId,
  };

  next();
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return next();

  try {
    const token = authHeader.slice(7);

    // Also respect blacklist in optional auth
    if (await isTokenBlacklisted(token)) return next();

    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      username: payload.username,
      deviceId: payload.deviceId,
      sessionId: payload.sessionId,
    };
  } catch {
    // Silently ignore invalid tokens in optional auth
  }

  next();
}