# CIPHER — Secure Messaging System

End-to-end encrypted real-time chat built with **Express 5 + MongoDB + Socket.IO** on the backend and **React 19 + Vite + TanStack Router** on the frontend.

---

## Features

- End-to-end encrypted messages (AES-256-GCM + HMAC-SHA256 integrity)
- Real-time delivery via Socket.IO with per-user personal rooms
- Invite-code connection system (6-digit one-time codes, 10-minute TTL)
- Unread badges and sidebar message previews that update instantly
- Self-destructing messages with configurable timers
- JWT auth (access + refresh tokens) with RSA-OAEP key pair generation
- Google OAuth 2.0 login via Passport.js (sign in with Google)
- Presence system (online/offline, typing indicators)
- Tamper detection with audit logging
- HTTPS/TLS transport encryption with mkcert self-signed certificate
- Redis-backed JWT blacklisting for secure logout (via Upstash)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend runtime | Node.js 20+ |
| Backend framework | Express 5 |
| Database | MongoDB 7 (Mongoose 9) |
| Real-time | Socket.IO 4 |
| Auth | JWT (jsonwebtoken), bcryptjs, Passport.js |
| OAuth | Google OAuth 2.0 (passport-google-oauth20) |
| Sessions | express-session |
| Validation | Zod |
| Cache / Blacklist | Redis (ioredis + Upstash) |
| Frontend framework | React 19 |
| Build tool | Vite 7 |
| Routing | TanStack Router v1 |
| Styling | Tailwind CSS v4 |
| Animations | Framer Motion |
| Package manager | pnpm 9 (workspaces) |
| Language | TypeScript 5.9 |

---

## Prerequisites

Install the following tools before running locally:

| Tool | Version | Download |
|---|---|---|
| Node.js | 20 or later | https://nodejs.org |
| pnpm | 9 or later | `npm install -g pnpm` |
| MongoDB Atlas | free cloud cluster | https://cloud.mongodb.com |
| mkcert | latest | https://github.com/FiloSottile/mkcert/releases |
| Git | any | https://git-scm.com |

> **Tip:** Use [nvm](https://github.com/nvm-sh/nvm) or [fnm](https://github.com/Schniz/fnm) to manage Node.js versions.

---

## Quick Start (Local Development)

### 1 — Clone and install

```bash
git clone <your-repo-url> cipher
cd cipher
pnpm install
```

### 2 — Configure environment variables

Copy the example files and fill in your values:

```bash
cp artifacts/api-server/.env.example    artifacts/api-server/.env
cp artifacts/cipher-frontend/.env.example artifacts/cipher-frontend/.env
```

Minimum required values (see [Environment Variables](#environment-variables) for all options):

**`artifacts/api-server/.env`**
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/cipher?retryWrites=true&w=majority
JWT_ACCESS_SECRET=any-long-random-string-min-32-chars
JWT_REFRESH_SECRET=different-long-random-string-min-32
INTEGRITY_SECRET=shared-secret-must-match-frontend
SESSION_SECRET=another-long-random-string-min-32-chars
ALLOWED_ORIGINS=https://localhost:3000
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
REDIS_URL=rediss://default:<token>@<your-upstash-url>:6379
```

**`artifacts/cipher-frontend/.env`**
```env
PORT=3000
BACKEND_PORT=5000
VITE_INTEGRITY_SECRET=shared-secret-must-match-backend
BASE_PATH=/
```

> `INTEGRITY_SECRET` (backend) and `VITE_INTEGRITY_SECRET` (frontend) **must be the same value**.
> Generate a strong secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

### 3 — Set up Google OAuth (required for Google login)

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a project → Configure the OAuth consent screen (External)
3. Go to **Credentials** → **Create OAuth 2.0 Client ID** → Web application
4. Add authorized redirect URI: `https://localhost:5000/api/auth/google/callback`
5. Copy the Client ID and Client Secret into your `.env` as shown above

### 4 — Set up MongoDB Atlas

CIPHER uses MongoDB Atlas (cloud) instead of a local MongoDB instance:

1. Create a free cluster at [cloud.mongodb.com](https://cloud.mongodb.com)
2. Create a database user with read/write permissions
3. Under **Network Access**, add `0.0.0.0/0` to allow all IPs
4. Click **Connect → Drivers**, copy the connection string and set:
```env
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/cipher?retryWrites=true&w=majority
```

### 5 — Set up HTTPS certificates (mkcert)

CIPHER requires HTTPS for both the backend and frontend in local development.

**Install mkcert:**
1. Download the latest `mkcert-v*-windows-amd64.exe` from [github.com/FiloSottile/mkcert/releases](https://github.com/FiloSottile/mkcert/releases)
2. Rename it to `mkcert.exe` and move it to `C:\Windows\System32\`

**Generate certificates:**
```bash
mkdir artifacts/api-server/certs
cd artifacts/api-server/certs
mkcert -install
mkcert localhost
```

This creates `localhost.pem` and `localhost-key.pem` in the `certs/` folder. The `mkcert -install` step installs a local CA so your browser trusts the certificate without warnings.

### 6 — Set up Redis JWT blacklisting (Upstash)

CIPHER uses Redis to immediately invalidate tokens on logout.

1. Create a free database at [upstash.com](https://upstash.com)
2. Name it `cipher`, choose a nearby region
3. Copy the connection URL and add it to your `.env`:
```env
REDIS_URL=rediss://default:<your-token>@<your-upstash-url>:6379
```

### 7 — Run the backend

```bash
pnpm --filter @workspace/api-server run dev:local
```

The API server starts at **https://localhost:5000**.

### 8 — Run the frontend

Open a second terminal:

```bash
pnpm --filter @workspace/cipher-frontend run dev:local
```

The Vite dev server starts at **https://localhost:3000**.

Open **https://localhost:3000** in your browser.

---

## Running Both Concurrently

```bash
# Install globally (one-time)
npm install -g concurrently

# Run both from the project root
concurrently \
  "pnpm --filter @workspace/api-server run dev:local" \
  "pnpm --filter @workspace/cipher-frontend run dev:local"
```

---

## Environment Variables

### Backend (`artifacts/api-server/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `5000` | Port the API server listens on |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `MONGODB_URI` | **Yes** | — | MongoDB Atlas connection string |
| `JWT_ACCESS_SECRET` | **Yes** | *(insecure default)* | HS256 signing secret for access tokens |
| `JWT_REFRESH_SECRET` | **Yes** | *(insecure default)* | HS256 signing secret for refresh tokens |
| `JWT_ACCESS_EXPIRES` | No | `15m` | Access token TTL (e.g. `15m`, `1h`) |
| `JWT_REFRESH_EXPIRES` | No | `7d` | Refresh token TTL (e.g. `7d`, `30d`) |
| `INTEGRITY_SECRET` | **Yes** | *(insecure default)* | HMAC-SHA256 key for message integrity — must match frontend |
| `SESSION_SECRET` | **Yes** | *(insecure default)* | Express session secret — required for Google OAuth |
| `GOOGLE_CLIENT_ID` | **Yes*** | — | Google OAuth 2.0 Client ID |
| `GOOGLE_CLIENT_SECRET` | **Yes*** | — | Google OAuth 2.0 Client Secret |
| `ALLOWED_ORIGINS` | No | `https://localhost:3000` | Comma-separated CORS allowed origins |
| `REDIS_URL` | **Yes** | — | Upstash Redis connection URL for JWT blacklisting |

> \* Required only if using Google OAuth login. Username/password login works without these.

> In **production**, all `*_SECRET` values must be set to strong random strings. Never commit `.env` to version control.

### Frontend (`artifacts/cipher-frontend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `3000` | Vite dev server port |
| `BACKEND_PORT` | No | `5000` | Target port for the `/api` proxy (local dev only) |
| `VITE_INTEGRITY_SECRET` | **Yes** | *(insecure default)* | Must match backend `INTEGRITY_SECRET` |
| `BASE_PATH` | No | `/` | URL base path for production deployments |

---

## Authentication

CIPHER supports two authentication methods:

### Username & Password
Standard registration with bcrypt-hashed passwords (12 rounds), JWT access + refresh token rotation, account lockout after 5 failed attempts, and optional TOTP-based two-factor authentication.

### Google OAuth 2.0
Users can sign in with their Google account via the "Continue with Google" button on the login and register pages. On first Google login, RSA-4096 E2EE key pairs are automatically generated client-side and saved to the server. Subsequent logins reuse the stored keys.

The OAuth flow:
```
Browser → GET /api/auth/google
       → Google consent screen
       → GET /api/auth/google/callback
       → JWT issued → redirect to /auth/callback
       → E2EE keys generated (first login only)
       → /chat
```

---

## HTTPS / TLS

CIPHER uses HTTPS for both the backend and frontend in local development, generated via [mkcert](https://github.com/FiloSottile/mkcert).

- Certificates are stored in `artifacts/api-server/certs/` (git-ignored — never commit them)
- The backend reads `localhost.pem` and `localhost-key.pem` at startup
- The Vite dev server is also configured to serve over HTTPS using the same certificates
- `mkcert -install` registers a local CA so browsers trust the certificate without warnings
- In production, replace with a CA-signed certificate (e.g. Let's Encrypt via nginx or Caddy)

---

## Redis JWT Blacklisting

On logout, the current access token is immediately stored in Redis with a TTL matching its remaining lifetime. Subsequent requests using that token are rejected with `401 Token has been revoked` — even if the token hasn't technically expired yet.

This is powered by [Upstash](https://upstash.com) (serverless Redis) via the `ioredis` client.

**How it works:**
1. User logs out → `POST /api/auth/logout`
2. Access token is extracted from the `Authorization` header
3. Token is stored in Redis as `blacklist:<token>` with a 15-minute TTL
4. Every authenticated request checks Redis before proceeding
5. If the token is found in Redis → `401 Token has been revoked`

**To verify it's working:**
1. Log in and copy your access token from Local Storage
2. Confirm it works: `GET /api/auth/me` with the token → `200`
3. Log out
4. Try again with the same token → `401 Token has been revoked`

---

## MongoDB Setup

CIPHER uses **MongoDB Atlas** (cloud-hosted) as the recommended database.

1. Create a free cluster at [cloud.mongodb.com](https://cloud.mongodb.com)
2. Create a database user with read/write permissions
3. Under Network Access, add `0.0.0.0/0` for dev (restrict in production)
4. Copy the connection string and set:
```env
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/cipher?retryWrites=true&w=majority
```
The `cipher` database and collections are created automatically on first run.

---

## Production Build

### Backend

```bash
pnpm --filter @workspace/api-server run build

PORT=5000 NODE_ENV=production \
  MONGODB_URI=<your-uri> \
  JWT_ACCESS_SECRET=<secret> \
  JWT_REFRESH_SECRET=<secret> \
  INTEGRITY_SECRET=<secret> \
  SESSION_SECRET=<secret> \
  GOOGLE_CLIENT_ID=<client-id> \
  GOOGLE_CLIENT_SECRET=<client-secret> \
  REDIS_URL=<your-upstash-url> \
  pnpm --filter @workspace/api-server run start
```

### Frontend

```bash
pnpm --filter @workspace/cipher-frontend run build:local

npx serve artifacts/cipher-frontend/dist/public -p 3000
```

In production, configure your web server (nginx, Caddy, etc.) to:
- Serve the built static files for all non-`/api` paths
- Reverse-proxy `/api` (including WebSocket upgrades) to the backend
- Terminate TLS with a CA-signed certificate (e.g. Let's Encrypt)

---

## Project Structure

```
cipher/
├── artifacts/
│   ├── api-server/              # Express backend
│   │   ├── src/
│   │   │   ├── config/          # Database connection, constants, passport.ts, redis.ts
│   │   │   ├── controllers/     # Route handlers (auth, chats, messages, users, connections)
│   │   │   ├── middleware/      # Auth, validation, security (CORS, helmet, rate-limit, XSS)
│   │   │   ├── models/          # Mongoose schemas (User, Chat, Message, InviteCode, Session)
│   │   │   ├── routes/          # Express routers
│   │   │   ├── services/        # Business logic (crypto, integrity, audit, token, 2fa, tokenBlacklist)
│   │   │   ├── sockets/         # Socket.IO handlers (chat, presence, auth)
│   │   │   ├── utils/           # Error helpers, response helpers
│   │   │   ├── validators/      # Zod schemas for request validation
│   │   │   ├── lib/             # Logger (pino)
│   │   │   ├── app.ts           # Express app setup
│   │   │   └── index.ts         # HTTPS server entry point
│   │   ├── certs/               # TLS certificates for local HTTPS (git-ignored)
│   │   ├── build.mjs            # esbuild bundler script
│   │   ├── .env.example         # Environment variable template
│   │   └── package.json
│   │
│   └── cipher-frontend/         # React frontend
│       ├── src/
│       │   ├── components/
│       │   │   ├── chat/        # ChatApp, ConnectModal, Notifications
│       │   │   └── ui/          # Shared UI primitives (shadcn/radix)
│       │   ├── context/         # AuthContext (JWT + key pair + Google OAuth), ThemeContext
│       │   ├── hooks/           # useHotkeys
│       │   ├── routes/          # TanStack Router pages (index, login, register, chat, settings, auth.callback)
│       │   ├── services/        # apiClient (fetch wrapper), type definitions
│       │   ├── sockets/         # Socket.IO client singleton
│       │   ├── utils/           # Crypto helpers
│       │   ├── layouts/         # AuthShell layout
│       │   └── main.tsx         # React entry point
│       ├── .env.example         # Environment variable template
├── vite.config.ts       # Vite config (HTTPS + dev proxy)
│       └── package.json
│
├── pnpm-workspace.yaml          # pnpm workspace + catalog pins
├── tsconfig.base.json           # Shared TypeScript config
└── README.md
```

---

## VS Code Setup

### Recommended Extensions

- **ESLint** — `dbaeumer.vscode-eslint`
- **Prettier** — `esbenp.prettier-vscode`
- **Tailwind CSS IntelliSense** — `bradlc.vscode-tailwindcss`
- **TypeScript + React** — built-in TypeScript support
- **MongoDB for VS Code** — `mongodb.mongodb-vscode` (optional, for DB browsing)
- **REST Client** — `humao.rest-client` (optional, for testing API endpoints)

### Workspace Settings

Create `.vscode/settings.json`:

```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "typescript.tsdk": "node_modules/typescript/lib",
  "tailwindCSS.experimental.configFile": "artifacts/cipher-frontend/src/index.css"
}
```

### Launch Configuration

Create `.vscode/launch.json` to debug the backend:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug API Server",
      "program": "${workspaceFolder}/artifacts/api-server/src/index.ts",
      "runtimeExecutable": "tsx",
      "runtimeArgs": ["watch"],
      "env": {
        "NODE_ENV": "development",
        "PORT": "5000"
      },
      "envFile": "${workspaceFolder}/artifacts/api-server/.env",
      "skipFiles": ["<node_internals>/**"],
      "sourceMaps": true
    }
  ]
}
```

---

## API Overview

All endpoints are prefixed with `/api`.

### Auth
| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Register with username, email, password |
| POST | `/api/auth/login` | Login, returns access + refresh tokens |
| POST | `/api/auth/refresh` | Refresh access token |
| POST | `/api/auth/logout` | Revoke session and blacklist access token |
| POST | `/api/auth/logout-all` | Revoke all sessions and blacklist current token |
| GET | `/api/auth/me` | Get current user profile |
| GET | `/api/auth/sessions` | List active sessions |
| POST | `/api/auth/2fa/setup` | Initiate 2FA setup |
| POST | `/api/auth/2fa/confirm` | Confirm and enable 2FA |
| POST | `/api/auth/2fa/disable` | Disable 2FA |
| POST | `/api/auth/change-password` | Change password (revokes all sessions) |
| GET | `/api/auth/google` | Redirect to Google OAuth consent screen |
| GET | `/api/auth/google/callback` | Google OAuth callback — issues JWT and redirects to frontend |

### Chats
| Method | Path | Description |
|---|---|---|
| GET | `/api/chats` | List my chats (paginated, sorted by last activity) |
| GET | `/api/chats/:chatId` | Get a single chat |

### Messages
| Method | Path | Description |
|---|---|---|
| GET | `/api/messages/chat/:chatId` | Fetch messages for a chat (paginated) |
| POST | `/api/messages/read/:chatId` | Mark all unread messages as read |
| DELETE | `/api/messages/:messageId` | Delete a message (sender only) |

### Connections
| Method | Path | Description |
|---|---|---|
| POST | `/api/connections/generate-code` | Generate a 6-digit invite code |
| POST | `/api/connections/connect` | Connect using another user's code |

### Users
| Method | Path | Description |
|---|---|---|
| PUT | `/api/users/keys` | Save E2EE key pair (used by Google OAuth users after first login) |

### Socket.IO Events (path: `/api/socket.io`)

**Client → Server**
| Event | Payload | Description |
|---|---|---|
| `chat:join` | `chatId: string` | Join a chat room |
| `message:send` | `{ chatId, encryptedMessage, iv, messageHash, nonce, timestamp }` | Send a message |
| `typing:start` | `chatId: string` | Broadcast typing started |
| `typing:stop` | `chatId: string` | Broadcast typing stopped |
| `presence:get_online` | — | Request list of online users |

**Server → Client**
| Event | Payload | Description |
|---|---|---|
| `message:received` | Message object | New message (sent to chat room + receiver's personal room) |
| `message:sent` | `{ messageId, chatId }` | Confirmation for sender |
| `typing:started` | `{ userId, username, chatId }` | Someone started typing |
| `typing:stopped` | `{ userId, chatId }` | Someone stopped typing |
| `presence:online` | `{ userId }` | User came online |
| `presence:offline` | `{ userId, lastSeen }` | User went offline |
| `presence:online_list` | `{ onlineUserIds: string[] }` | Full list of online users |
| `chat:new` | `{ chat }` | New chat created (via invite code) |

---

## Troubleshooting

### "ECONNREFUSED — Cannot connect to MongoDB"
- Check `MONGODB_URI` is set to your Atlas connection string in `.env`
- Verify your Atlas cluster is running and your IP is whitelisted under Network Access

### Google login redirects to `/login?error=google_failed`
- Verify `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set correctly in `.env`
- Check that `https://localhost:5000/api/auth/google/callback` is listed as an authorized redirect URI in Google Cloud Console
- Ensure `SESSION_SECRET` is set — it is required for the OAuth handshake

### Socket.IO not connecting in local dev
- Ensure the Vite proxy is active (check `vite.config.ts`)
- Confirm backend is running on port 5000 (`curl https://localhost:5000/api/health -k`)
- Check browser console for WebSocket errors

### "Message integrity verification failed"
- `VITE_INTEGRITY_SECRET` (frontend) and `INTEGRITY_SECRET` (backend) must be identical
- Ensure both `.env` files have been saved and both servers restarted

### "Token has been revoked" after login
- This means a previously blacklisted token is being reused
- Clear Local Storage in your browser and log in again for a fresh token

### Redis connection errors
- Verify `REDIS_URL` is correctly set in `.env` with your Upstash credentials
- Check the Upstash dashboard to confirm the database is active

### Frontend shows blank page after build
- Run `pnpm --filter @workspace/cipher-frontend run build:local` (sets `BASE_PATH=/`)
- Serve from the correct directory: `artifacts/cipher-frontend/dist/public/`
- Make sure your web server is configured for SPA routing (return `index.html` for all paths)

### pnpm install fails
- Ensure pnpm 9+: `pnpm --version`
- Clear cache: `pnpm store prune && pnpm install`
- On Windows: use Git Bash, not PowerShell or CMD

---

## Security Notes

- JWT secrets, session secret, and integrity secret must be **strong random strings** in production
- Never commit `.env` files — they are in `.gitignore`
- `artifacts/api-server/certs/` is git-ignored — never commit TLS private keys
- MongoDB Atlas should have IP restrictions enabled in production (not `0.0.0.0/0`)
- CORS is restricted to `ALLOWED_ORIGINS` in production
- All messages are stored as ciphertext — the server never sees plaintext content
- Rate limiting is applied to all auth endpoints (10 req/15 min in production)
- Google OAuth users have E2EE keys generated client-side on first login — the server never sees the private key
- Revoked JWT tokens are stored in Redis with TTL — logout is immediately effective
- HTTPS is enforced on both frontend and backend in all environments

---

## License

MIT
