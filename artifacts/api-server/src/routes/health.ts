import { Router, type IRouter, type Request, type Response } from "express";
import mongoose from "mongoose";

const router: IRouter = Router();

const STATUS_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>SecureChat API</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#0d1117;color:#e6edf3;min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:48px 16px}
  .logo{font-size:28px;font-weight:700;letter-spacing:-0.5px;color:#f0f6fc;margin-bottom:6px}
  .logo span{color:#58a6ff}
  .tagline{font-size:14px;color:#8b949e;margin-bottom:40px}
  .badge{display:inline-flex;align-items:center;gap:6px;background:#161b22;border:1px solid #238636;border-radius:20px;padding:6px 14px;font-size:13px;color:#3fb950;font-weight:500;margin-bottom:40px}
  .dot{width:8px;height:8px;border-radius:50%;background:#3fb950;animation:pulse 2s infinite}
  @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;width:100%;max-width:860px;margin-bottom:40px}
  .card{background:#161b22;border:1px solid #30363d;border-radius:12px;padding:20px}
  .card h3{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.8px;color:#8b949e;margin-bottom:14px}
  .endpoint{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #21262d;font-size:13px}
  .endpoint:last-child{border-bottom:none}
  .method{font-size:10px;font-weight:700;padding:2px 7px;border-radius:4px;min-width:42px;text-align:center}
  .GET{background:#0d419d;color:#79c0ff}
  .POST{background:#1f4a23;color:#56d364}
  .DELETE{background:#4a1c1c;color:#ffa198}
  .path{color:#cdd9e5;font-family:'SF Mono',Consolas,monospace;font-size:12px}
  .desc{color:#6e7681;font-size:11px;margin-left:auto}
  .stats{display:flex;gap:24px;justify-content:center;flex-wrap:wrap;margin-bottom:40px}
  .stat{text-align:center}
  .stat .val{font-size:32px;font-weight:700;color:#58a6ff}
  .stat .lbl{font-size:12px;color:#6e7681;margin-top:2px}
  .footer{font-size:12px;color:#6e7681;text-align:center}
  .footer a{color:#58a6ff;text-decoration:none}
</style>
</head>
<body>
<div class="logo">Secure<span>Chat</span> API</div>
<div class="tagline">End-to-end encrypted real-time chat backend</div>
<div class="badge"><span class="dot"></span> All systems operational</div>

<div class="stats">
  <div class="stat"><div class="val">AES-256</div><div class="lbl">Message Encryption</div></div>
  <div class="stat"><div class="val">RSA-4096</div><div class="lbl">Key Exchange</div></div>
  <div class="stat"><div class="val">HMAC</div><div class="lbl">Integrity Verification</div></div>
  <div class="stat"><div class="val">TOTP</div><div class="lbl">Two-Factor Auth</div></div>
</div>

<div class="grid">
  <div class="card">
    <h3>Authentication</h3>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/auth/register</span><span class="desc">Register</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/auth/login</span><span class="desc">Login</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/auth/refresh</span><span class="desc">Rotate tokens</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/auth/logout</span><span class="desc">Revoke session</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/auth/me</span><span class="desc">Profile</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/auth/sessions</span><span class="desc">Active devices</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/auth/2fa/setup</span><span class="desc">TOTP setup</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/auth/2fa/verify</span><span class="desc">TOTP verify</span></div>
  </div>
  <div class="card">
    <h3>Encrypted Messaging</h3>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/chats</span><span class="desc">Create chat</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/chats</span><span class="desc">List chats</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/chats/:id/session-key</span><span class="desc">AES key</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/messages</span><span class="desc">Send message</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/messages/chat/:id</span><span class="desc">History</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/messages/:id/verify</span><span class="desc">HMAC check</span></div>
    <div class="endpoint"><span class="method DELETE">DELETE</span><span class="path">/api/messages/:id</span><span class="desc">Delete</span></div>
  </div>
  <div class="card">
    <h3>Key Exchange &amp; Users</h3>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/keys/user/:id</span><span class="desc">Public key</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/keys/my-private-key</span><span class="desc">Encrypted priv key</span></div>
    <div class="endpoint"><span class="method POST">POST</span><span class="path">/api/keys/rotate</span><span class="desc">Rotate keypair</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/users/search</span><span class="desc">Search users</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/users/audit-log</span><span class="desc">Security events</span></div>
    <div class="endpoint"><span class="method GET">GET</span><span class="path">/api/healthz</span><span class="desc">Health check</span></div>
  </div>
</div>

<div class="footer">
  SecureChat &mdash; production-grade E2EE chat backend &nbsp;|&nbsp;
  <a href="/api/healthz">Health</a> &nbsp;|&nbsp;
  Node.js 22 · Express 5 · MongoDB · Socket.IO
</div>
</body>
</html>`;

router.get("/", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(STATUS_PAGE);
});

router.get("/health", (_req: Request, res: Response) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? "connected" : dbState === 2 ? "connecting" : "disconnected";
  res.json({
    success: true,
    data: {
      status: "ok",
      db: dbStatus,
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

router.get("/healthz", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

export default router;
