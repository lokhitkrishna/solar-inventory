# Solar Installation Progress Monitoring App

Monorepo for field verification of rooftop solar installations against planned equipment.

## Repository Layout
- `backend/` — Node.js + Express + TypeScript + Prisma (PostgreSQL) API
- `mobile/` — React Native + Expo (TypeScript) mobile app
- `web/` — Desktop report & photo download web app (Phase 7)
- `docs/` — Project context and architecture docs

## Prerequisites
- Node.js 20+ and npm 10+
- PostgreSQL 16 (via Docker `docker compose up -d` in `backend/`, or a cloud Postgres like Neon)

## Quick Start

### 1. Backend
```bash
cd backend
cp .env.example .env
# Edit .env with your DATABASE_URL (or start local Postgres with: docker compose up -d)
npm install
npm run prisma:generate
npm run prisma:migrate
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
# Set EXPO_PUBLIC_API_URL (e.g. http://10.0.2.2:4000/api/v1 for Android emulator, or http://<LAN-IP>:4000/api/v1 for a physical device)
npm install
npm start
```

### 3. Root Convenience Scripts
Run from the repository root (uses `npm --prefix`, no npm workspaces):
- `npm run backend:dev` / `npm run mobile:start`
- `npm run typecheck`
- `npm run lint`
- `npm test`
