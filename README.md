# Solar Installation Progress Monitoring App

Monorepo for field verification of rooftop solar installations against planned equipment.

## Repository Layout
- `backend/` — Node.js + Express + TypeScript + Prisma (PostgreSQL) API
- `mobile/` — React Native + Expo (TypeScript) offline-first mobile app
- `web/` — Vite + React + TypeScript desktop report & photo ZIP download portal
- `docs/` — Project context and architecture docs

## Prerequisites
- Node.js 20+ and npm 10+
- PostgreSQL 16 (via Docker `docker compose up -d` in `backend/`, or Neon)

## Quick Start

### 1. Backend
```bash
cd backend
cp .env.example .env
# Start local Postgres (port 5433) or paste Neon DATABASE_URL in .env
docker compose up -d
npm install
npm run prisma:generate
npm run prisma:migrate
npm run seed:admin
npm run seed:demo-sites
npm run dev
```
Verify health endpoint:
```bash
curl http://localhost:4000/api/v1/health
```

### 2. Mobile
```bash
cd mobile
cp .env.example .env
# Emulator: http://10.0.2.2:4000/api/v1
# Physical phone (same Wi-Fi): http://<YOUR_LAN_IP>:4000/api/v1
npm install
npm start
```

### 3. Web Reports Portal
```bash
cd web
cp .env.example .env
npm install
npm run dev
```

### 4. Root Verification Commands
```bash
npm run typecheck
npm run lint
npm test
```

## Deployment
- **PostgreSQL:** Provision on Neon (or Render Postgres) and set `DATABASE_URL`.
- **Backend (Render):** Deploy `backend/` using [backend/Dockerfile](backend/Dockerfile). Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, and `STORAGE_DRIVER=s3` (+ `S3_*` credentials for AWS S3 / Cloudflare R2).
- **Web Portal (Render / Static Host):** Build `web/` (`npm run build` -> `web/dist/`) with `VITE_API_URL` pointing to the deployed backend `/api/v1`.
- **Android APK (EAS Build):** Run `cd mobile && eas build -p android --profile preview` (uses `mobile/eas.json`) with `EXPO_PUBLIC_API_URL` set to the deployed backend URL.
