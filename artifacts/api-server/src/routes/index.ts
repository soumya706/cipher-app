import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth.routes";
import usersRouter from "./users.routes";
import chatsRouter from "./chats.routes";
import messagesRouter from "./messages.routes";
import keysRouter from "./keys.routes";
import connectionsRouter from "./connections.routes";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/chats", chatsRouter);
router.use("/messages", messagesRouter);
router.use("/keys", keysRouter);
router.use("/connections", connectionsRouter);

export default router;
