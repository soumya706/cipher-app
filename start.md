## Start MongoDB first

mongod --dbpath /c/data/db

## Terminal 1 — Backend

cd "/c/Users/soumy/Downloads/Cipher-secureChatApp-main/Cipher-secureChatApp-main"
pnpm --filter @workspace/api-server run dev:local

## Terminal 2 — Frontend

cd "/c/Users/soumy/Downloads/Cipher-secureChatApp-main/Cipher-secureChatApp-main"
pnpm --filter @workspace/cipher-frontend run dev:local