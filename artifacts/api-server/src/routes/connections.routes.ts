import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware";
import { generateInviteCode, connectWithCode } from "../controllers/connections.controller";

const router = Router();

router.use(authenticate);

router.post("/generate-code", generateInviteCode);
router.post("/connect", connectWithCode);

export default router;
