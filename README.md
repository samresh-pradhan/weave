# 🕸️ Weave

Your bookmark intelligence layer. Sync Chrome and X bookmarks, auto-enrich with AI, discover connections, and study on demand.

---

## Project Structure

```
weave/
├── backend/          # Node.js + Express + TypeScript API
├── app/              # React Native (Expo) mobile app
└── chrome-extension/ # Chrome Manifest V3 extension
```

---

## Quick Start

### 1. Start infrastructure (PostgreSQL + Redis)

```bash
cd backend
docker compose up -d
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in: ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_CLIENT_ID/SECRET, X_CLIENT_ID/SECRET
```

### 3. Run database migrations

```bash
cd backend
npm install
npm run db:migrate
```

### 4. Start the backend

```bash
npm run dev
# Server runs on http://localhost:3000
# Enrichment worker + sync scheduler start automatically
```

### 5. Start the mobile app

```bash
cd ../app
npm install
npx expo start
# Scan QR with Expo Go (iOS/Android) or press i/a for simulator
```

### 6. Load the Chrome extension

1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** → select the `chrome-extension/` folder
4. Click the Weave icon in your toolbar
5. Log in with your Weave email and password
6. Bookmarks sync immediately, then every 3 hours

---

## API Keys You Need

| Key | Where to get |
|---|---|
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) |
| `OPENAI_API_KEY` | [platform.openai.com](https://platform.openai.com) |
| `GOOGLE_CLIENT_ID/SECRET` | [Google Cloud Console](https://console.cloud.google.com) → OAuth 2.0 |
| `X_CLIENT_ID/SECRET` | [developer.twitter.com](https://developer.twitter.com) → OAuth 2.0 App |

---

## Architecture

```
Mobile App (React Native)
    ↓ HTTPS
Backend API (Express + TypeScript)
    ├── Auth routes (/auth)
    ├── OAuth routes (/oauth) — Google, X
    ├── Bookmark routes (/bookmarks)
    └── Study routes (/study)
    
Background workers (BullMQ):
    └── Enrichment pipeline per bookmark:
        fetch → summarise (Claude Haiku) → tag → embed (OpenAI) → link

Decay scheduler (cron):
    └── Inbox → archived after 6 months
    └── Library → archived after 12 months

Database: PostgreSQL + pgvector
Cache/Queues: Redis
```

---

## Cost Estimate (running the app)

- **Personal use (~100 bookmarks/month):** ~$0.35/month
- **100 users:** ~$36/month
- Uses Claude Haiku for enrichment, Sonnet for study sessions
- Batch API reduces costs ~50% at scale

---

## Roadmap

- [ ] Instagram sync (Phase 2)
- [ ] YouTube Watch Later sync (Phase 2)  
- [ ] Visual knowledge graph (Phase 2)
- [ ] Push notifications for study suggestions (Phase 2)
- [ ] Shared collections / social (Phase 3)
