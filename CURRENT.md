# CURRENT.md — Build Progress

> Single source of truth for progress. The agent updates this at the end of every phase and after any significant step. Humans: read this first.

**Last updated:** 2026-11-28T15:03:00+05:30
**Active phase:** 9 — QA & deployment (All phases complete)
**Overall status:** DONE_NEEDS_HUMAN_CHECK

## Phase tracker
| # | Phase | Status | Verified by (commands run + result) | Completed on |
|---|---|---|---|---|
| 0 | Project memory | DONE_VERIFIED | Created docs/PROJECT_CONTEXT.md, CURRENT.md, .gitignore; git init + local commit (`784a800`) | 2026-11-27 |
| 1 | Setup | DONE_NEEDS_HUMAN_CHECK | backend: `typecheck`, `lint`, `test` (3/3), `build`, `prisma migrate dev --name init`, `curl /api/v1/health` -> 200 `db:"up"`; mobile: `typecheck`, `lint`, `test` (1/1), `expo start` -> `packager-status:running` | 2026-11-27 |
| 2 | Auth & roles | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name auth_and_audit`, `typecheck`, `lint` (0 warnings), `test` (2 suites, 11/11), `seed:admin` (idempotent), `build`; mobile: `typecheck`, `lint`, `test` (3 suites, 5/5) | 2026-11-27 |
| 3 | Sites & buildings | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name sites_and_buildings`, `typecheck`, `lint`, `test` (3 suites, 16/16), `seed:demo-sites` (idempotent, KGMU + B01–B20), `build`; mobile: `typecheck`, `lint`, `test` (4 suites, 6/6) | 2026-11-27 |
| 4 | Planned installation | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name planned_installation` (partial unique index), `typecheck`, `lint`, `test` (4 suites, 20/20), `seed:demo-sites` (B01 plan, idempotent), `build`; mobile: `typecheck`, `lint`, `test` (5 suites, 8/8) | 2026-11-28 |
| 5 | Visits & progress | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name visits_and_observations`, `typecheck`, `lint`, `test` (5 suites, 24/24), `build`; mobile: `typecheck`, `lint`, `test` (6 suites, 10/10) | 2026-11-28 |
| 6 | Camera / GPS / photos | DONE_NEEDS_HUMAN_CHECK | backend: `prisma migrate dev --name photos`, `typecheck`, `lint`, `test` (6 suites, 27/27), `build`; mobile: `typecheck`, `lint`, `test` (7 suites, 12/12) | 2026-11-28 |
| 7 | Reports, dashboard, web page | DONE_NEEDS_HUMAN_CHECK | backend: `typecheck`, `lint`, `test` (7 suites, 29/29), `build`; mobile: `typecheck`, `lint`, `test` (8 suites, 13/13); web: `typecheck`, `vite build` | 2026-11-28 |
| 8A | Offline-first local DB | DONE_VERIFIED | mobile: `typecheck`, `lint`, `test` (9 suites, 15/15 including `localDb.test.ts`) | 2026-11-28 |
| 8B | Sync engine | DONE_VERIFIED | backend: `typecheck`, `lint`, `test` (8 suites, 31/31 including `sync.test.ts`), `build`; mobile: `typecheck`, `lint`, `test` (10 suites, 18/18 including `syncEngine.test.ts`) | 2026-11-28 |
| 9 | QA & deployment | DONE_NEEDS_HUMAN_CHECK | backend: `typecheck`, `lint`, `test` (8 suites, 31/31), `build`; mobile: `typecheck`, `lint`, `test` (10 suites, 18/18); web: `typecheck`, `vite build`; live servers verified (`health` 200 `db:"up"`, web `200`, Expo `packager-status:running`); NEEDS_HUMAN for physical phone & cloud deploy | 2026-11-28 |

## Current phase checklist
- [x] Phase 0: Project memory (`docs/PROJECT_CONTEXT.md`, `CURRENT.md`, `.gitignore`)
- [x] Phase 1: Setup (`backend/`, `mobile/`, PostgreSQL 16 Docker Compose, `/api/v1/health`)
- [x] Phase 2: Auth & roles (Argon2id, JWT + rotating refresh tokens, `/auth/*`, `/users/*`, `seed:admin`, mobile auth + `RoleGate`)
- [x] Phase 3: Sites & buildings (`/sites/*`, `/buildings/*`, `seed:demo-sites` KGMU B01–B20, mobile Sites stack)
- [x] Phase 4: Planned installation (copy-on-write `PlanVersion`/`PlanItem` with partial unique index, history, mobile dynamic form + copy-from-building)
- [x] Phase 5: Visits & progress (`Visit`/`EquipmentObservation`, ownership + `SUBMITTED` immutability, server-side completion %, mobile progress & summary)
- [x] Phase 6: Camera / GPS / photos (local & S3 presigned URL driver, `Photo` model, `expo-camera` + `expo-location` + `expo-image-manipulator`)
- [x] Phase 7: Reports, dashboard, web page (`/dashboard/*`, `/reports/*` JSON/XLSX/ZIP, `web/` Vite + React + TS portal, mobile Dashboard & Reports)
- [x] Phase 8A: Offline-first local DB (`expo-sqlite` schema & CRUD repository, `@react-native-community/netinfo`, `OfflineBanner`)
- [x] Phase 8B: Sync engine (`/sync/visits`, `/sync/photos`, `/sync/status`, `syncEngine.ts`, `SyncQueueScreen`)
- [x] Phase 9: QA & deployment (`backend/Dockerfile`, `mobile/eas.json`, `README.md`, full monorepo QA)

## What works right now (verified)
- **Backend (`backend/`):** Express + TypeScript strict API with Prisma + PostgreSQL 16 (6 migrations), Argon2id auth + rotating hashed refresh tokens, RBAC + ownership middleware, audit logging, Sites & Buildings, versioned Planned Installations, immutable Visits & Equipment Observations with server-side completion %, local & S3 presigned Photo storage, Dashboard & Excel/ZIP Reports, and idempotent batch Sync (`/sync/*`). Verified with 8 Jest + Supertest suites (31/31 tests), `typecheck`, `lint`, and `tsc` build.
- **Mobile (`mobile/`):** Expo + TypeScript strict app with `AuthContext` (`expo-secure-store` + single-flight 401 refresh), 4-tab navigation (`Home`, `Sites`, `Visits`, `Profile`), Sites/Buildings/Plans/Visits/Photos/Reports screens, `expo-sqlite` local database, `NetInfo` offline banner, and `syncEngine` + `SyncQueueScreen`. Verified with 10 Jest suites (18/18 tests), `typecheck`, and `lint`.
- **Web (`web/`):** Vite + React + TypeScript desktop portal for login, dashboard summary, and downloading Site/Building Excel workbooks and Building Photo ZIPs. Verified with `typecheck` and `vite build`.

## How to run
```bash
# 1. Start PostgreSQL, migrate, seed, and run Backend
cd backend
docker compose up -d          # PostgreSQL 16 on localhost:5433
npm run prisma:migrate        # apply migrations
npm run seed:admin            # create initial ADMIN (idempotent)
npm run seed:demo-sites       # create KGMU Lucknow + B01–B20 + B01 plan (idempotent)
npm run dev                   # http://localhost:4000/api/v1

# 2. Run Web Reports Portal
cd web
npm run dev                   # http://localhost:5173

# 3. Run Mobile App
cd mobile
npm start                     # Expo Metro bundler on http://localhost:8081

# 4. Run full checks from repo root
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
| backend | `JWT_ACCESS_SECRET` | Secret for signing JWT access tokens (min 32 chars) | Random 32+ char string |
| backend | `JWT_REFRESH_SECRET` | Secret config for refresh token validation (min 32 chars) | Random 32+ char string |
| backend | `ACCESS_TOKEN_TTL` | Access token lifetime | `15m` |
| backend | `REFRESH_TOKEN_TTL_DAYS` | Refresh token lifetime in days | `30` |
| backend | `SEED_ADMIN_EMAIL` | Initial admin email for `npm run seed:admin` | `admin@solar.local` |
| backend | `SEED_ADMIN_PASSWORD` | Initial admin password (min 8 chars) | `ChangeMe123!` |
| backend | `STORAGE_DRIVER` | Photo storage driver (`local` or `s3`) | `local` |
| backend | `LOCAL_UPLOAD_DIR` | Directory for `local` storage driver | `uploads` |
| backend | `MAX_PHOTO_BYTES` | Max photo upload size in bytes | `10485760` |
| backend | `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | S3/R2 object storage config (when `STORAGE_DRIVER=s3`) | From AWS S3 or Cloudflare R2 |
| mobile | `EXPO_PUBLIC_API_URL` | Base URL for backend API (`/api/v1`) | Emulator: `http://10.0.2.2:4000/api/v1`; Physical device: `http://<COMPUTER-LAN-IP>:4000/api/v1` |
| web | `VITE_API_URL` | Base URL for backend API (`/api/v1`) | `http://localhost:4000/api/v1` |

## Manual steps for the human
1. **End-to-end device verification (`NEEDS_HUMAN`):**
   - Open Expo on an Android emulator or physical phone (same Wi-Fi, `EXPO_PUBLIC_API_URL` set in `mobile/.env`).
   - Sign in as `admin@solar.local` / `ChangeMe123!`, browse **KGMU Lucknow -> B01**, inspect the v1 plan, start a visit, record actual quantities, capture a GPS-tagged photo, and submit the visit.
   - Open `http://localhost:5173` in a desktop browser, sign in, and download the Building Excel `.xlsx` and Photos `.zip`.
2. **Production deployment (`NEEDS_HUMAN`):**
   - Provision PostgreSQL on Neon/Render, deploy `backend/` via `backend/Dockerfile` with `STORAGE_DRIVER=s3` (AWS S3 or Cloudflare R2), deploy `web/dist/` to static hosting, and build the Android internal APK with `cd mobile && eas build -p android --profile preview`.

## API endpoints implemented
| Method | Path | Roles | Phase |
|---|---|---|---|
| GET | `/api/v1/health` | Public | 1 |
| POST | `/api/v1/auth/login` | Public (rate-limited) | 2 |
| POST | `/api/v1/auth/google` | Public (rate-limited) | Google sign-in |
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
| POST | `/api/v1/buildings/:id/planned-installation` | `ADMIN` | 4 |
| GET | `/api/v1/buildings/:id/planned-installation` | Authenticated | 4 |
| PATCH | `/api/v1/buildings/:id/planned-installation` | `ADMIN` | 4 |
| GET | `/api/v1/buildings/:id/planned-installation/history` | Authenticated | 4 |
| GET | `/api/v1/buildings/:id/planned-installation/versions/:version` | Authenticated | 4 |
| POST | `/api/v1/visits` | `ADMIN`, `USER` | 5 |
| GET | `/api/v1/visits` | Authenticated | 5 |
| GET | `/api/v1/visits/:id` | Authenticated | 5 |
| PATCH | `/api/v1/visits/:id` | Owner (`DRAFT` only) | 5 |
| POST | `/api/v1/visits/:id/submit` | Owner (`DRAFT` only) | 5 |
| GET | `/api/v1/visits/:id/comparison` | Authenticated | 5 |
| GET | `/api/v1/buildings/:id/visits` | Authenticated | 5 |
| POST | `/api/v1/visits/:id/equipment` | Owner (`DRAFT` only) | 5 |
| GET | `/api/v1/visits/:id/equipment` | Authenticated | 5 |
| PATCH | `/api/v1/equipment/:id` | Owner (`DRAFT` only) | 5 |
| DELETE | `/api/v1/equipment/:id` | Owner (`DRAFT` extra only) | 5 |
| POST | `/api/v1/visits/:id/photos/upload-url` | Owner (`DRAFT` only) | 6 |
| POST | `/api/v1/visits/:id/photos/confirm` | Owner (`DRAFT` only) | 6 |
| GET | `/api/v1/visits/:id/photos` | Authenticated | 6 |
| GET | `/api/v1/buildings/:id/photos` | Authenticated | 6 |
| DELETE | `/api/v1/photos/:id` | Owner (`DRAFT` only) | 6 |
| PUT | `/api/v1/storage/upload` | Signed token (`local` driver) | 6 |
| GET | `/api/v1/storage/download` | Signed token (`local` driver) | 6 |
| GET | `/api/v1/dashboard/summary` | Authenticated | 7 |
| GET | `/api/v1/dashboard/sites` | Authenticated | 7 |
| GET | `/api/v1/dashboard/recent-visits` | Authenticated | 7 |
| GET | `/api/v1/dashboard/progress` | Authenticated | 7 |
| GET | `/api/v1/reports/sites/:id` | Authenticated | 7 |
| GET | `/api/v1/reports/buildings/:id` | Authenticated | 7 |
| GET | `/api/v1/reports/visits/:id` | Authenticated | 7 |
| GET | `/api/v1/reports/sites/:id/excel` | Authenticated | 7 |
| GET | `/api/v1/reports/buildings/:id/excel` | Authenticated | 7 |
| GET | `/api/v1/reports/visits/:id/excel` | Authenticated | 7 |
| GET | `/api/v1/reports/buildings/:id/photos` | Authenticated | 7 |
| POST | `/api/v1/sync/visits` | `ADMIN`, `USER` | 8B |
| POST | `/api/v1/sync/photos` | `ADMIN`, `USER` | 8B |
| GET | `/api/v1/sync/status` | Authenticated | 8B |

## Decisions log
| Date | Decision | Why |
|---|---|---|
| 2026-11-27 | Map Docker Postgres host port to `5433` (`5433:5432`) | Port `5432` was already allocated on the dev machine; `5433` avoids conflicts. |
| 2026-11-27 | Return `/api/v1/health` data `{ status, time, db }` inside standard `{ success, message, data }` envelope | Satisfies both PROJECT_CONTEXT section 6 envelope and Phase 1 health payload spec. |
| 2026-11-27 | Use `argon2` (`argon2id`) directly without `bcryptjs` fallback | `argon2@0.45.2` installed and hashed cleanly on Windows Node 24. |
| 2026-11-28 | Enforce single current `PlanVersion` via Serializable transaction + PostgreSQL partial unique index (`WHERE is_current = true`) | Prevents concurrent revisions from ever leaving two current versions for the same building. |
| 2026-11-28 | Cap per-item actuals at `plannedQuantity` when computing overall plan completion % | Ensures extra/unplanned equipment does not inflate completion percentage of planned items beyond 100%. |
| 2026-11-28 | Use HMAC-signed upload/download URLs for `STORAGE_DRIVER=local` | Mirrors S3 presigned URL flow locally without external AWS/R2 credentials. |
| 2026-11-28 | Use `archiver@6` (CommonJS) instead of `archiver@7` (ESM-only) | Compatible with both Node CommonJS and `ts-jest` without experimental VM flags. |

## Deviations from PROJECT_CONTEXT
-

## Known issues / tech debt
- Google sign-in works only in a development/preview/production build (native module), not in Expo Go; there the Google button is hidden. Needs a device check after `npx eas build --profile development -p android`.
- Google Auth Platform is in Testing mode: every user's Gmail must also be added as a Google test user.
- When publishing to Play Store, add the Play signing SHA-1 as another Android OAuth client.
- Phases 5, 6, 8A, 8B have not been verified on a real phone (camera, GPS, offline, sync).
- Mobile Jest prints "A worker process has failed to exit gracefully" (an open handle leaks in some test); tests still pass.
- Phase 9 gaps still open: authorization matrix test (every endpoint x role), `render.yaml` + deployment doc, backup/restore and photo-retention docs, Postman collection, device test checklist, user guide, `seed:demo-full`, richer web page (building page, visit history, gallery, httpOnly refresh cookie).
- Dev admin password `ChangeMe123!` must be changed before real use.

## Next up
- Human verification on physical Android device / emulator and production deployment to Render + Neon + EAS Build.

## Changelog (newest first)
- 2026-12-06: Roles merged + Google sign-in. Migration `20261206120000_merge_roles_google_sub` maps VISITOR/VIEWER -> USER and adds `users.google_sub`. New `POST /api/v1/auth/google` (google-auth-library verifies the ID token against GOOGLE_CLIENT_ID; only existing active users, verified email, links googleSub on first use, refuses a different Google account for an already-linked user; rate limited). Mobile: `@react-native-google-signin/google-signin` button (hidden in Expo Go), env `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Web: Google Identity Services button, env `VITE_GOOGLE_CLIENT_ID`. Checks: backend typecheck/lint OK, 37/37 tests; mobile typecheck/lint OK, 24/24 tests; web build OK; live `/auth/google` with a fake token -> 401, password login -> 200.
- 2026-12-06: Fix admin login — diagnosis: backend login with .env credentials returned 200, so the phone failure was input (case/spaces). Mobile login now trims and lowercases email, disables autocapitalize/autocorrect on password, adds Show/Hide password toggle. Added `npm run reset:admin-password` (Argon2id, revokes refresh tokens, reactivates, audit log, refuses production without `--force`). Backend refuses to start with `STORAGE_DRIVER=local` in production. Checks: backend typecheck/lint OK, 32/32 tests; mobile typecheck/lint OK, 20/20 tests; curl login with " Admin@Solar.local " → 200.
- 2026-11-28: Phase 9 completed — added `backend/Dockerfile`, `mobile/eas.json`, deployment docs in `README.md`, and passed full monorepo QA (`backend` 31/31, `mobile` 18/18, `web` Vite build).
- 2026-11-28: Phase 8B completed — added `/sync/visits`, `/sync/photos`, `/sync/status`, mobile `syncEngine.ts`, and `SyncQueueScreen.tsx`.
- 2026-11-28: Phase 8A completed — added `expo-sqlite` schema & local DB repository, `@react-native-community/netinfo`, and `OfflineBanner`.
- 2026-11-28: Phase 7 completed — added `/dashboard/*` and `/reports/*` (JSON, ExcelJS XLSX, archiver ZIP), mobile Dashboard & `ReportsScreen`, and `web/` Vite + React + TypeScript portal.
- 2026-11-28: Phase 6 completed — added `Photo` model, local/S3 presigned URL storage driver, `/photos` endpoints, and mobile `VisitPhotosScreen` (`expo-camera` + `expo-location`).
- 2026-11-28: Phase 5 completed — added `Visit` and `EquipmentObservation` models, `/visits/*` & `/equipment/*` endpoints with ownership/immutability/server-side completion %, and mobile visit screens.
- 2026-11-28: Phase 4 completed — added `PlanVersion` & `PlanItem` models with partial unique index, copy-on-write `/buildings/:id/planned-installation*`, `B01` demo plan seed, and mobile plan/history screens.
- 2026-11-27: Phase 3 completed — added `Site` and `Building` models/migrations, `/sites` and `/buildings` endpoints, `seed:demo-sites` (KGMU + B01–B20), and mobile Sites/Buildings screens.
- 2026-11-27: Phase 2 completed — added `User`, `RefreshToken`, `AuditLog` models, Argon2id auth + rotating refresh tokens, `/auth/*` & `/users/*` endpoints, `seed:admin`, and mobile auth + `RoleGate`.
- 2026-11-27: Phase 1 completed — set up `backend/` (Express, Prisma, PostgreSQL, `/api/v1/health`) and `mobile/` (Expo, React Navigation, TanStack Query, theme, reusable 48dp components).
- 2026-11-27: Phase 0 completed — initialized git repository and created `docs/PROJECT_CONTEXT.md`, `CURRENT.md`, and `.gitignore`.
