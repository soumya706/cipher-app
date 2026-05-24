import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware";
import {
  searchUsers,
  getUserById,
  getUserPublicKey,
  updateProfile,
  getMyAuditLog,
  removeDevice,
} from "../controllers/users.controller";
import { User } from "../models/User";
import { sendSuccess } from "../utils/response";

const router = Router();

router.use(authenticate);

router.get("/search", searchUsers);
router.get("/audit-log", getMyAuditLog);
router.get("/:id", getUserById);
router.get("/key/:username", getUserPublicKey);
router.patch("/me", updateProfile);
router.delete("/me/devices/:deviceId", removeDevice);

// Save E2EE keys for Google OAuth users (called once after first Google login)
router.put("/keys", async (req, res, next) => {
  try {
    const { publicKey, encryptedPrivateKey, keyIv } = req.body;
    await User.findByIdAndUpdate(req.user!.id, {
      publicKey,
      encryptedPrivateKey,
      keyIv,
    });
    sendSuccess(res, { message: "Keys saved successfully" });
  } catch (err) {
    next(err);
  }
});

export default router;