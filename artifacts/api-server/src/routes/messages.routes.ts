import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  sendMessage,
  getChatMessages,
  markChatRead,
  deleteMessage,
  verifyMessageHash,
} from "../controllers/messages.controller";
import { sendMessageSchema } from "../validators/message.validator";

const router = Router();

router.use(authenticate);

router.post("/", validate(sendMessageSchema), sendMessage);
router.get("/chat/:chatId", getChatMessages);
router.post("/read/:chatId", markChatRead);
router.delete("/:messageId", deleteMessage);
router.get("/:messageId/verify", verifyMessageHash);

export default router;
