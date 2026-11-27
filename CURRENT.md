# CURRENT.md — Build Progress

> Single source of truth for progress. The agent updates this at the end of every phase and after any significant step. Humans: read this first.

**Last updated:** 2026-11-27T19:43:00+05:30
**Active phase:** 3 — Sites & buildings
**Overall status:** DONE_NEEDS_HUMAN_CHECK

## Phase tracker
| # | Phase | Status | Verified by (commands run + result) | Completed on |
|---|---|---|---|---|
| 0 | Project memory | DONE_VERIFIED | Created docs/PROJECT_CONTEXT.md, CURRENT.md, .gitignore; git init + local commit | 2026-11-27 |
| 1 | Setup | DONE_NEEDS_HUMAN_CHECK | backend: `typecheck`, `lint`, `test` (3/3), `build`, `prisma migrate dev --name init`, `curl /api/v1/health` -> 200 `db:"up"`; mobile: `typecheck`, `lint`, `test` (1/1), `expo start` -> `packager-status:running`; NEEDS_HUMAN for device/emulator check | 2026-11-27 |
| 2 | Auth & roles | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name auth_and_audit`, `typecheck`, `lint` (0 warnings), `test` (2 suites, 11/11), `seed:admin` (idempotent), `build`; mobile: `typecheck`, `lint`, `test` (3 suites, 5/5); NEEDS_HUMAN for device login/restart/role check | 2026-11-27 |
| 3 | Sites & buildings | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name sites_and_buildings`, `typecheck`, `lint`, `test` (3 suites, 16/16), `seed:demo-sites` (idempotent, KGMU + B01–B20), `build`; mobile: `typecheck`, `lint`, `test` (4 suites, 6/6); NEEDS_HUMAN for device Sites/Buildings check | 2026-11-27 |
| 4 | Planned installation | NOT_STARTED | | |
| 5 | Visits & progress | NOT_STARTED | | |
| 6 | Camera / GPS / photos | NOT_STARTED | | |
| 7 | Reports, dashboard, web page | NOT_STARTED | | |
| 8A | Offline-first local DB | NOT_STARTED | | |
| 8B | Sync engine | NOT_STARTED | | |
| 9 | QA & deployment | NOT_STARTED | | |

## Current phase checklist
- [x] `backend/`: Prisma `Site` and `Building` models + migration (`20261127140909_sites_and_buildings`)
- [x] `backend/`: Validators, services (with audit logs), controllers, and routes for `/sites` and `/buildings`
- [x] `backend/`: `npm run seed:demo-sites` idempotent script (KGMU Lucknow with B01–B20)
- [x] `mobile/`: Sites stack (`SiteListScreen`, `SiteDetailScreen`/`BuildingListScreen`, `BuildingOverviewScreen`)
- [x] `mobile/`: Admin-only (`RoleGate`) Add/Edit Site, Add/Edit Building, Archive Site confirmation
- [x] Tests: backend Supertest sites/buildings/permissions/409/archive suite + mobile `SiteListScreen` render & search test
- [x] Run all checks (`typecheck`, `lint`, `test`, `seed:demo-sites`), update `CURRENT.md`, commit `"Phase 3: sites & buildings"`

## What works right now (verified)
- Project memory (`docs/PROJECT_CONTEXT.md`, `CURRENT.md`) and `.gitignore` are in place.
- `backend/`:
  - Express + TypeScript strict API with Helmet, CORS allowlist, `pino-http` request IDs, Zod env validation, central error envelope, and `GET /api/v1/health`.
  - Prisma + PostgreSQL models: `AppSetting`, `User`, `RefreshToken`, `AuditLog`, `Site`, `Building`.
  - Auth & Users: Argon2id passwords, JWT access + rotating hashed refresh tokens, rate-limited `/auth/login` & `/auth/refresh`, `authenticate` + `requireRole` + `assertOwner`, `writeAudit`, `npm run seed:admin`.
  - Sites & Buildings: CRUD + archive (`DELETE /sites/:id`), paginated search/filter, building progress summary, `GET /buildings/:id/overview`, duplicate 409 & archived-site guards, `npm run seed:demo-sites` (KGMU Lucknow with B01–B20).
- `mobile/`:
  - Auth flow (`LoginScreen`, `AuthContext`, `expo-secure-store`, single-flight 401 refresh, `ProfileScreen`, Admin `UsersScreen`, `useRole`/`RoleGate`).
  - Sites & Buildings flow (`SiteListScreen` with search, status chips, infinite scroll, pull-to-refresh; `SiteDetailScreen` with building list + admin edit/archive/add building; `BuildingOverviewScreen` skeleton).

## How to run
```bash
# Backend (from repo root)
cd backend
docker compose up -d          # starts PostgreSQL 16 on localhost:5433
npm run prisma:migrate        # applies migrations
npm run seed:admin            # creates initial ADMIN from .env (idempotent)
npm run seed:demo-sites       # creates KGMU Lucknow + 20 buildings B01–B20 (idempotent)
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
| backend | `JWT_ACCESS_SECRET` | Secret for signing JWT access tokens (min 32 chars) | Generate random 32+ char string |
| backend | `JWT_REFRESH_SECRET` | Secret config for refresh token validation (min 32 chars) | Generate random 32+ char string |
| backend | `ACCESS_TOKEN_TTL` | Access token lifetime | `15m` |
| backend | `REFRESH_TOKEN_TTL_DAYS` | Refresh token lifetime in days | `30` |
| backend | `SEED_ADMIN_EMAIL` | Initial admin email for `npm run seed:admin` | `admin@solar.local` |
| backend | `SEED_ADMIN_PASSWORD` | Initial admin password (min 8 chars) | `ChangeMe123!` |
| mobile | `EXPO_PUBLIC_API_URL` | Base URL for backend API (`/api/v1`) | Emulator: `http://10.0.2.2:4000/api/v1`; Physical device: `http://<COMPUTER-LAN-IP>:4000/api/v1` |

## Manual steps for the human
1. **Seed demo data (if not already run):**
   ```bash
   cd backend
   npm run seed:admin
   npm run seed:demo-sites
   npm run dev
   ```
2. **Verify Sites & Buildings on device or emulator (`NEEDS_HUMAN`):**
   - Sign in as ADMIN (`admin@solar.local` / `ChangeMe123!`) and open the **Sites** tab.
   - Confirm **KGMU Lucknow** (`KGMU`) appears with **20** buildings, tap it to browse **B01–B20**, and tap a building to view the **Building Overview** skeleton.
   - Confirm ADMIN sees **Add Site**, **Edit Site**, **Archive**, and **Add Building** controls, while a `VISITOR` or `VIEWER` does not.

## API endpoints implemented
| Method | Path | Roles | Phase |
|---|---|---|---|
| GET | `/api/v1/health` | Public | 1 |
| POST | `/api/v1/auth/login` | Public (rate-limited) | 2 |
| POST | `/api/v1/auth/refresh` | Public (rate-limited) | 2 |
| POST | `/api/v1/auth/logout` | Public | 2 |
| GET | `/api/v1/auth/me` | Authenticated | 2 |
| POST | `/api/v1/users` | `ADMIN` | 2 |
| GET | `/api/v1/users` | `ADMIN` | 2 |
| GET | `/api/v1/users/:id` | `ADMIN` | 2 |
| PATCH | `/api/v1/users/:id` | `ADMIN` | 2 |
| PATCH | `/api/v1/users/:id/status` | `ADMIN` | 2 |
| POST | `/api/v1/sites` | `ADMIN` | 3 |
| GET | `/api/v1/sites` | Authenticated | 3 |
| GET | `/api/v1/sites/:id` | Authenticated | 3 |
| PATCH | `/api/v1/sites/:id` | `ADMIN` | 3 |
| DELETE | `/api/v1/sites/:id` | `ADMIN` (archives) | 3 |
| POST | `/api/v1/sites/:siteId/buildings` | `ADMIN` | 3 |
| GET | `/api/v1/sites/:siteId/buildings` | Authenticated | 3 |
| GET | `/api/v1/buildings/:id` | Authenticated | 3 |
| PATCH | `/api/v1/buildings/:id` | `ADMIN` | 3 |
| GET | `/api/v1/buildings/:id/overview` | Authenticated | 3 |

## Decisions log
| Date | Decision | Why |
|---|---|---|
| 2026-11-27 | Map Docker Postgres host port to `5433` (`5433:5432`) | Port `5432` was already allocated on the dev machine; `5433` avoids conflicts. |
| 2026-11-27 | Return `/api/v1/health` data `{ status, time, db }` inside standard `{ success, message, data }` envelope | Satisfies both PROJECT_CONTEXT section 6 envelope and Phase 1 health payload spec. |
| 2026-11-27 | Use `argon2` (`argon2id`) directly without `bcryptjs` fallback | `argon2@0.45.2` installed and hashed cleanly on Windows Node 24. |

## Deviations from PROJECT_CONTEXT
-

## Known issues / tech debt
-

## Next up
- Phase 4: Planned installation

## Changelog (newest first)
- 2026-11-27: Phase 3 completed — added `Site` and `Building` models/migrations, `/sites` and `/buildings` endpoints with audit logs, `seed:demo-sites` (KGMU Lucknow + B01–B20), and mobile `SiteListScreen`, `SiteDetailScreen`, and `BuildingOverviewScreen`.
- 2026-11-27: Phase 2 completed — added `User`, `RefreshToken`, `AuditLog` models, Argon2id auth + rotating refresh tokens, `/auth/*` & `/users/*` endpoints, `seed:admin`, and mobile `AuthContext`, single-flight 401 refresh interceptor, `LoginScreen`, `ProfileScreen`, `UsersScreen`, and `useRole`/`RoleGate`.
- 2026-11-27: Phase 1 completed — set up `backend/` (Express, Prisma, PostgreSQL, `/api/v1/health`) and `mobile/` (Expo, React Navigation, TanStack Query, theme, reusable 48dp components, health status on Home tab).
- 2026-11-27: Phase 0 completed — initialized git repository and created `docs/PROJECT_CONTEXT.md`, `CURRENT.md`, and `.gitignore`.
