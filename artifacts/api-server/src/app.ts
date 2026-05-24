import express, { type Express } from "express";
import pinoHttp from "pino-http";
import { logger } from "./lib/logger";
import router from "./routes";
import session from "express-session";
import passport from "./config/passport";
import {
  helmetMiddleware,
  rateLimiter,
  mongoSanitizer,
  xssSanitizer,
  corsMiddleware,
  timestampValidator,
} from "./middleware/security.middleware";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";

const app: Express = express();

app.set("trust proxy", 1);

app.use(helmetMiddleware);
app.use(corsMiddleware);

// ── Google OAuth session (must be before passport) ───────────────────────────
app.use(session({
    secret: process.env["SESSION_SECRET"] || "fallback-secret",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, httpOnly: true, maxAge: 5 * 60 * 1000 },
}));
app.use(passport.initialize());
app.use(passport.session());



app.use(rateLimiter);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

app.use(mongoSanitizer);
app.use(xssSanitizer);
app.use(timestampValidator);

app.use("/api", router);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
