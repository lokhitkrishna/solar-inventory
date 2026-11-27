# CURRENT.md — Build Progress

> Single source of truth for progress. The agent updates this at the end of every phase and after any significant step. Humans: read this first.

**Last updated:** 2026-11-27T19:15:00+05:30
**Active phase:** 1 — Setup
**Overall status:** DONE_NEEDS_HUMAN_CHECK

## Phase tracker
| # | Phase | Status | Verified by (commands run + result) | Completed on |
|---|---|---|---|---|
| 0 | Project memory | DONE_VERIFIED | Created docs/PROJECT_CONTEXT.md, CURRENT.md, .gitignore; git init + local commit | 2026-11-27 |
| 1 | Setup | DONE_NEEDS_HUMAN_CHECK | backend: `typecheck`, `lint`, `test` (3/3), `build`, `prisma migrate dev --name init`, `curl /api/v1/health` -> 200 `db:"up"`; mobile: `typecheck`, `lint`, `test` (1/1), `expo start` -> `packager-status:running`; NEEDS_HUMAN for device/emulator check | 2026-11-27 |
| 2 | Auth & roles | NOT_STARTED | | |
| 3 | Sites & buildings | NOT_STARTED | | |
| 4 | Planned installation | NOT_STARTED | | |
| 5 | Visits & progress | NOT_STARTED | | |
| 6 | Camera / GPS / photos | NOT_STARTED | | |
| 7 | Reports, dashboard, web page | NOT_STARTED | | |
| 8A | Offline-first local DB | NOT_STARTED | | |
| 8B | Sync engine | NOT_STARTED | | |
| 9 | QA & deployment | NOT_STARTED | | |

## Current phase checklist
- [x] Repo basics: `README.md`, `.editorconfig`, `.prettierrc`, root `package.json`
- [x] `backend/`: folder structure, `config/env.ts` (Zod), `app.ts` / `server.ts`, middleware, response helpers, error handler
- [x] `backend/`: Prisma PostgreSQL init, `AppSetting` model, first migration, `GET /api/v1/health`
- [x] `backend/`: ESLint, Prettier, Jest + Supertest health test, `.env.example`, `docker-compose.yml`
- [x] `mobile/`: Expo TypeScript setup, folder structure, React Navigation, TanStack Query, axios
- [x] `mobile/`: theme, reusable 48dp components, 4-tab navigation, Home server health check
- [x] `mobile/`: ESLint, Prettier, Jest (`jest-expo`) component test
- [x] Run acceptance checks (`typecheck`, `lint`, `test`, Prisma migrate, `curl /api/v1/health`, Expo start) and update `CURRENT.md`
- [x] Local git commit `"Phase 1: setup"`

## What works right now (verified)
- Project memory (`docs/PROJECT_CONTEXT.md`, `CURRENT.md`) and `.gitignore` are in place.
- `backend/`: Express + TypeScript strict API with Helmet, CORS allowlist, `pino-http` request IDs, Zod env validation, central error envelope, Prisma + PostgreSQL `app_settings` migration (`20261127134211_init`), and `GET /api/v1/health` returning `200` with `db: "up"`.
- `mobile/`: Expo TypeScript strict shell with theme colors, 48dp reusable components (`Screen`, `Button`, `Input`, `Card`, `LoadingView`, `ErrorView`, `EmptyView`), 4-tab navigation (`Home`, `Sites`, `Visits`, `Profile`), and `HomeScreen` querying `GET /api/v1/health`.

## How to run
```bash
# Backend (from repo root)
cd backend
docker compose up -d          # starts PostgreSQL 16 on localhost:5433
npm run prisma:migrate        # applies migrations
npm run dev                   # starts API on http://localhost:4000/api/v1

# Mobile (from repo root)
cd mobile
npm start                     # starts Expo Metro bundler

# Checks (from repo root)
npm run typecheck
npm run lint
npm test
```

## Environment variables
| Package | Variable | Purpose | Example / where to get it |
|---|---|---|---|
| backend | `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| backend | `PORT` | HTTP server port | `4000` |
| backend | `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5433/solar_inventory?schema=public` |
| backend | `CORS_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:8081,http://localhost:5173` |
| backend | `LOG_LEVEL` | Pino log level | `info` |
| mobile | `EXPO_PUBLIC_API_URL` | Base URL for backend API (`/api/v1`) | Emulator: `http://10.0.2.2:4000/api/v1`; Physical device: `http://<COMPUTER-LAN-IP>:4000/api/v1` |

## Manual steps for the human
1. **Database setup (choose one option):**
   - **Option A — Local Docker:** Run `cd backend && docker compose up -d` (starts PostgreSQL 16 on port `5433`), copy `backend/.env.example` to `backend/.env`, and run `npm run prisma:migrate`.
   - **Option B — Free Neon database:** Create a project at https://neon.tech, copy the PostgreSQL connection string into `DATABASE_URL` in `backend/.env`, then run `cd backend && npm run prisma:migrate`.
2. **Verify mobile app on device or emulator (`NEEDS_HUMAN`):**
   - Start the backend: `cd backend && npm run dev`.
   - Configure `mobile/.env` from `mobile/.env.example`:
     - **Android emulator:** `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api/v1`
     - **Physical phone:** `EXPO_PUBLIC_API_URL=http://<YOUR_COMPUTER_LAN_IP>:4000/api/v1` (ensure your computer and phone are on the **same Wi-Fi network**, and Windows Firewall allows inbound TCP on port `4000`).
   - Run `cd mobile && npm start`, open in Android emulator or Expo Go on your phone, and confirm the **Home** tab displays **"Server connected"**.

## API endpoints implemented
| Method | Path | Roles | Phase |
|---|---|---|---|
| GET | `/api/v1/health` | Public | 1 |

## Decisions log
| Date | Decision | Why |
|---|---|---|
| 2026-11-27 | Map Docker Postgres host port to `5433` (`5433:5432`) | Port `5432` was already allocated on the dev machine; `5433` avoids conflicts. |
| 2026-11-27 | Return `/api/v1/health` data `{ status, time, db }` inside standard `{ success, message, data }` envelope | Satisfies both PROJECT_CONTEXT section 6 envelope and Phase 1 health payload spec. |

## Deviations from PROJECT_CONTEXT
-

## Known issues / tech debt
-

## Next up
- Phase 2: Auth & roles

## Changelog (newest first)
- 2026-11-27: Phase 1 completed — set up `backend/` (Express, Prisma, PostgreSQL, `/api/v1/health`) and `mobile/` (Expo, React Navigation, TanStack Query, theme, reusable 48dp components, health status on Home tab).
- 2026-11-27: Phase 0 completed — initialized git repository and created `docs/PROJECT_CONTEXT.md`, `CURRENT.md`, and `.gitignore`.
