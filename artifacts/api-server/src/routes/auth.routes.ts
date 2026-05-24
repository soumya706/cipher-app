import { Router } from "express";
import { authRateLimiter } from "../middleware/security.middleware";
import { validate } from "../middleware/validate.middleware";
import passport from "../config/passport";
import { googleCallback } from "../controllers/auth.controller";
import { authenticate } from "../middleware/auth.middleware";
import {
  register,
  login,
  refreshToken,
  logout,
  logoutAll,
  initiate2FA,
  confirm2FA,
  disable2FA,
  changePassword,
  getProfile,
  getSessions,
} from "../controllers/auth.controller";
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  setup2FASchema,
  verify2FASchema,
  disable2FASchema,
  changePasswordSchema,
} from "../validators/auth.validator";

const router = Router();

router.post("/register", authRateLimiter, validate(registerSchema), register);
router.post("/login", authRateLimiter, validate(loginSchema), login);
router.post("/refresh", validate(refreshTokenSchema), refreshToken);
router.post("/logout", authenticate, logout);
router.post("/logout-all", authenticate, logoutAll);

router.get("/me", authenticate, getProfile);
router.get("/sessions", authenticate, getSessions);

router.post("/2fa/setup", authenticate, validate(setup2FASchema), initiate2FA);
router.post("/2fa/confirm", authenticate, validate(verify2FASchema), confirm2FA);
router.post("/2fa/disable", authenticate, validate(disable2FASchema), disable2FA);

router.post("/change-password", authenticate, validate(changePasswordSchema), changePassword);


// Google OAuth — Step 1: redirect to Google
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

// Google OAuth — Step 2: Google redirects back here
router.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: "http://localhost:3000/login?error=google_failed",
  }),
  googleCallback
);


export default router;
