import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware";
import { getPublicKey, getMyEncryptedPrivateKey, updateKeyPair } from "../controllers/keys.controller";

const router = Router();

router.use(authenticate);

router.get("/my-private-key", getMyEncryptedPrivateKey);
router.get("/user/:userId", getPublicKey);
router.put("/", updateKeyPair);

export default router;
