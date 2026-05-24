import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  createChat,
  getMyChats,
  getChatById,
  leaveChat,
  getEncryptedSessionKey,
} from "../controllers/chats.controller";
import { createChatSchema } from "../validators/message.validator";

const router = Router();

router.use(authenticate);

router.post("/", validate(createChatSchema), createChat);
router.get("/", getMyChats);
router.get("/:chatId", getChatById);
router.post("/:chatId/leave", leaveChat);
router.get("/:chatId/session-key", getEncryptedSessionKey);

export default router;
