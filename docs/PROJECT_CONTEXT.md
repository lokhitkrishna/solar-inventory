# PROJECT CONTEXT — Solar Installation Progress Monitoring App

## 1. Product
Field visitors verify, on behalf of a bank, the ACTUAL physical progress of rooftop solar installations against the PLANNED equipment.

Case-study facts (these are the real requirements):
- About 8 users in total.
- A site is an institution (example: KGMU Lucknow) with 2–20 buildings. Not every building is visited every round (example: 18 of 20).
- Each building has planned equipment, entered once by an admin: modules, inverters, ACDB, other equipment.
- Each visit (revisits happen every 3–6 months) records only ACTUAL installed quantities, remarks, and about 10 GPS-tagged photos per building.
- Every visit is a NEW record. History is never overwritten.
- Building-wise Excel report and building-wise photos must be downloadable to a desktop computer.
- Everyone can VIEW everything. Only the visiting person can EDIT their own visit.
- Field connectivity is poor, so drafts and photos must work offline and sync later.
- The app must be simple and user-friendly for non-technical field staff.

### Core workflow
Admin creates users -> Admin creates a site and its buildings -> Admin enters planned installation data -> User selects a building -> app loads the existing plan -> User records actual quantities and remarks -> User captures photographs and GPS -> User submits a new visit record -> Admin/User reviews history and downloads reports.
Most important design decision: keep planned data separate from visit records and never overwrite previous visits.

## 2. Final tech stack
- Mobile: React Native + Expo (TypeScript, strict), React Navigation (native-stack + bottom-tabs), React Hook Form + Zod, TanStack Query, expo-secure-store, expo-camera, expo-location, expo-image-manipulator, expo-file-system, expo-sqlite, @react-native-community/netinfo.
- Backend: Node.js + Express + TypeScript (strict), Zod validation, Helmet, CORS allowlist, express-rate-limit, pino logging, Jest + Supertest.
- Database: PostgreSQL + Prisma ORM (NOT MongoDB/Mongoose). Use raw SQL inside Prisma migrations where Prisma cannot express something (e.g. partial unique indexes).
- Photo storage: S3-compatible object storage (AWS S3 or Cloudflare R2) via @aws-sdk/client-s3 and presigned URLs. A local-disk dev driver also exists. (NOT Cloudinary.)
- Auth: JWT access tokens (short-lived) + rotating refresh tokens stored hashed in the database; passwords hashed with Argon2id (`argon2`), falling back to `bcryptjs` only if argon2 will not install.
- Reports: ExcelJS for workbooks, archiver for streamed photo ZIPs.
- Web: a small download/reports web page (Vite + React + TypeScript) in `web/`, built in Phase 7.
- Hosting: backend on Render (Docker or Node), Postgres on Neon or Render. Android distribution via EAS Build internal APK.
- Repo layout: `mobile/`, `backend/`, `web/`, `docs/`, root README.md, CURRENT.md. Separate package.json per project (no npm workspaces). Root scripts may delegate with `npm --prefix`.

## 3. Key design decisions
1. PostgreSQL + Prisma: the data is relational and planned-vs-actual is a join.
2. Photos live in S3-compatible object storage, never in the database.
3. Plan versioning uses plan_versions + plan_items tables, so a plan can be revised without losing history.
4. Observations reference a plan_item_id (null = extra equipment not in the plan).
5. No per-site user assignment in v1: all users can view all sites; only the visit's own visitor can edit it.
6. Visits carry clientVisitId (unique) for idempotent sync; visitNumber is assigned by the server inside a transaction.
7. A small web page for desktop downloads is built in Phase 7.
8. Mobile is offline-first from Phase 8A: the UI reads and writes SQLite, and a sync engine talks to the server.

## 4. Non-negotiable rules
1. The mobile app talks ONLY to the backend API. No database credentials or secret keys in mobile code. EXPO_PUBLIC_* values are public.
2. Planned data is separate from visit data. Changing a plan creates a NEW plan_version; visits store the plan_version_id they were checked against.
3. A SUBMITTED visit (and its observations and photos) is immutable. Enforce in the service layer and cover with tests. No endpoint may edit or delete it.
4. All calculations (remaining quantity, completion %) are done on the server. Never trust a percentage sent by the client.
5. Authorization is enforced on the backend for every endpoint (role middleware + resource ownership checks). Hiding buttons in the UI is not security.
6. Validate every request body, query and param with Zod. Use one consistent error envelope. Never leak stack traces. Never reveal whether an email exists.
7. Photos are never stored in the database. Use presigned, time-limited URLs. Validate file type and size. Never accept client-supplied storage URLs.
8. Every list endpoint is paginated (default pageSize 20, max 100) and filterable.
9. Sync writes are idempotent. Retrying must never create duplicates.
10. Write audit_logs for: user created/updated/deactivated, site/building created/updated/archived, plan version created, visit submitted, report exported.
11. Store all timestamps in UTC (ISO-8601). Display in Asia/Kolkata.
12. Thin controllers: route -> middleware -> controller -> service -> Prisma. Business rules live in services.
13. Everything must run on Windows, macOS and Linux. No bash-only scripts; use cross-platform npm scripts.
14. Never commit secrets. Keep an up-to-date .env.example in every package.
15. TypeScript strict. No `any` unless justified by a comment.

## 5. Permission matrix
Two roles only (2026-12-06: VISITOR and VIEWER merged into USER; there is no read-only role).

| Action | ADMIN | USER |
|---|---|---|
| Manage users | yes | no |
| Create/edit/archive sites and buildings | yes | no |
| Create/revise planned installation | yes | no |
| View sites, buildings, plans, visits, photos, dashboard | yes | yes |
| Create a visit | yes | yes |
| Edit / add photos to / submit a visit | only if it is their own DRAFT visit | only if it is their own DRAFT visit |
| Download reports and photo ZIPs | yes | yes |

Sign-in: email + password, or "Sign in with Google" (POST /auth/google with a Google ID token). Google sign-in never creates accounts: the verified Google email must match a user the admin already created and is active; on first use the user's googleSub is stored and later Google sign-ins must match it.

## 6. API conventions
- Base path /api/v1. Success: { "success": true, "message": "...", "data": ... }.
- Error: { "success": false, "error": { "code": "SOME_CODE", "message": "...", "details": ... } }.
- Lists: data = { items: [...], page, pageSize, total }.
- Use the endpoint names in section 10.

## 7. UI conventions
- Light neutral background #F7F9FB, navy text #0B2545, solar-green accent #2E9E5B, warning #E0A100, error #C0392B.
- Minimum 48dp tap targets, large fonts, minimal typing (steppers, pickers, sensible defaults, prefilled planned quantities).
- Bottom tabs: Home, Sites, Visits, Profile. Admin-only items (Users, Planned installation edit) appear only for ADMIN.
- Every screen has loading, empty and error states. Show offline/sync status clearly.

## 8. Target data model (create each table in the phase that needs it)
- users: id uuid, name, email unique lowercase, passwordHash, googleSub unique nullable, role ADMIN|USER, isActive, timestamps
- refresh_tokens: id, userId, tokenHash unique, deviceId, expiresAt, revokedAt, replacedById, createdAt
- sites: id, siteCode unique, institutionName, address, city, state, latitude, longitude, status ACTIVE|COMPLETED|INACTIVE, archivedAt, createdById, timestamps
- buildings: id, siteId, buildingCode, buildingName, description, status NOT_STARTED|IN_PROGRESS|COMPLETED|ON_HOLD, archivedAt, timestamps; unique(siteId, buildingCode)
- plan_versions: id, buildingId, version int, isCurrent bool, changeNote, createdById, createdAt; unique(buildingId, version); partial unique index on (buildingId) WHERE isCurrent
- plan_items: id, planVersionId, equipmentType MODULE|INVERTER|ACDB|OTHER, make, specification, capacity decimal, capacityUnit (Wp|kW|other), quantity int >= 0, sortOrder
- visits: id, buildingId, visitorId, planVersionId, visitNumber, visitDate, status DRAFT|SUBMITTED, progressStatus NOT_STARTED|IN_PROGRESS|COMPLETED|ON_HOLD, remarks, latitude, longitude, accuracyMeters, clientVisitId unique nullable, deviceId, submittedAt, timestamps; unique(buildingId, visitNumber)
- equipment_observations: id, visitId, planItemId nullable (null = extra equipment), equipmentType, make, specification, capacity, capacityUnit, plannedQuantity (snapshot), actualQuantity (nullable in draft, required at submit), remarks, timestamps
- photos: id, visitId, buildingId, storageKey unique, category SOLAR_MODULES|INVERTER|ACDB|INSTALLATION_AREA|OTHER, latitude, longitude, accuracyMeters, capturedAt, uploadedById, fileSize, mimeType, width, height, clientPhotoId unique nullable, createdAt
- audit_logs: id, userId, action, entityType, entityId, changes jsonb, createdAt
- app_settings: key, value (e.g. MIN_PHOTOS_TO_SUBMIT, MAX_GPS_ACCURACY_METERS)

## 9. Working protocol for EVERY phase
1. First read docs/PROJECT_CONTEXT.md and CURRENT.md.
2. Write a short plan and save it into the "Current phase checklist" in CURRENT.md BEFORE coding.
3. Implement in small steps. After each major step run typecheck, lint and tests, then tick the checklist.
4. Run the acceptance checks for real. Record each command and a one-line result in the "Verified by" column. If something cannot be run by you (needs a phone, credentials, an account), mark it NEEDS_HUMAN and write exact steps. Never claim something works unless you ran it.
5. Do not build ahead into later phases. Do not refactor unrelated code. If an earlier phase has a bug that blocks you, fix it minimally and log it.
6. Make small decisions yourself and log them in the Decisions log. Stop and ask only when blocked on credentials/accounts or when requirements conflict.
7. End of phase: fully update CURRENT.md, make a local git commit "Phase N: <name>" (never push), print a summary of at most 10 lines, and STOP. Do not start the next phase.
## 10. API endpoint catalogue (base /api/v1)
- Health: GET /health
- Auth: POST /auth/login, POST /auth/logout, POST /auth/refresh, GET /auth/me
- Users (ADMIN): POST /users, GET /users, GET /users/:id, PATCH /users/:id, PATCH /users/:id/status
- Sites: POST /sites (ADMIN), GET /sites, GET /sites/:id, PATCH /sites/:id (ADMIN), DELETE /sites/:id (ADMIN, archives)
- Buildings: POST /sites/:siteId/buildings (ADMIN), GET /sites/:siteId/buildings, GET /buildings/:id, PATCH /buildings/:id (ADMIN), GET /buildings/:id/overview
- Planned installation: POST, GET, PATCH /buildings/:id/planned-installation (writes ADMIN), GET /buildings/:id/planned-installation/history, GET /buildings/:id/planned-installation/versions/:version
- Visits: POST /visits, GET /visits, GET /visits/:id, PATCH /visits/:id, POST /visits/:id/submit, GET /buildings/:id/visits, GET /visits/:id/comparison
- Equipment observations: POST /visits/:id/equipment, GET /visits/:id/equipment, PATCH /equipment/:id, DELETE /equipment/:id
- Photos: POST /visits/:id/photos/upload-url, POST /visits/:id/photos/confirm, GET /visits/:id/photos, GET /buildings/:id/photos, DELETE /photos/:id
- Reports: GET /reports/sites/:id, GET /reports/buildings/:id, GET /reports/visits/:id (JSON); GET /reports/visits/:id/excel, GET /reports/buildings/:id/excel, GET /reports/sites/:id/excel (XLSX); GET /reports/buildings/:id/photos (ZIP)
- Dashboard: GET /dashboard/summary, GET /dashboard/sites, GET /dashboard/recent-visits, GET /dashboard/progress
- Sync: POST /sync/visits, POST /sync/photos, GET /sync/status
Example login response: { success: true, message: "Login successful", data: { accessToken, user: { id, name, role } } }.
Example create-visit response data: { visitId, visitNumber, status: "DRAFT", plannedInstallation: { version, modules, inverters } }.

## 11. Mobile screen plan
Design direction: light neutral background, navy text, restrained solar-green highlights, large tap targets, clear progress indicators, minimal typing, short common visitor workflow.
1. Login: logo, email, password, login, forgot-password link (can show "contact your admin"), validation feedback.
2. Dashboard: welcome, site/building counts, completed/ongoing/pending summary, recent visits, Start Visit.
3. Site list: search, filters, institution cards, location, building count and progress.
4. Building list: building name/code, status, last visit, open action.
5. Building overview: plan summary, latest actual progress, visit history, Start New Visit.
6. Planned installation: module, inverter, ACDB and other-equipment forms (admin edit).
7. Actual progress: prefilled planned quantities, actual quantities, add extra equipment, remarks.
8. Camera/GPS: camera, category, captured timestamp, GPS accuracy, photo count and upload state.
9. Visit summary: visitor, building, date, plan vs actual, photo count, location, submit.
10. Visit history: chronological visits, progress, date, photos, comparison.
11. Reports: select site/building/visit; export Excel and photo archive.
12. Profile/settings: role, password change, sync queue, logout.
Bottom navigation: Home (dashboard and summary), Sites (institution and building discovery), Visits (history and drafts), Profile (account and sync settings). Admin-only navigation additionally exposes user management and planned installation management.

## 12. Folder structure
Monorepo. The current workspace folder IS the repo root (do not create a parent or nested project folder). Inside it: {mobile, backend, web, docs, README.md, CURRENT.md, .gitignore}
mobile/: assets/, src/{components, screens/{auth,dashboard,sites,buildings,visits,photos,reports,profile}, navigation, services, database, hooks, context, utils, types, theme}, app.json, package.json, tsconfig.json
backend/: prisma/, src/{config, controllers, routes, services, middleware, validators, utils, types, app.ts, server.ts}, tests/, .env.example, package.json, tsconfig.json
Flow: route -> middleware -> controller -> service -> Prisma. Keep business rules in services.

## 13. Offline sync states
- LOCAL_DRAFT: saved on device, not queued yet
- PENDING_SYNC: waiting for upload
- SYNCING: upload in progress
- SYNCED: server confirmed the save
- FAILED: upload failed and needs retry or user attention
Rules: generate a stable clientVisitId per local visit; keep photos in app-managed local storage until upload succeeds; use a persistent upload queue with exponential retry for transient failures; never delete local records or photos until the server confirms; handle plan-version conflicts explicitly and never overwrite silently; show per-record sync outcomes and allow manual retry; sync must be idempotent and return per-record success/failure so one bad record never blocks a batch.

## 14. Security and operations checklist
- Hash passwords (Argon2id); short-lived access tokens; secure refresh-token handling; HTTPS only; validate all request bodies.
- Check role AND resource ownership on every protected API. Rate-limit login and sensitive endpoints; do not leak account existence.
- Indexes on siteId, buildingId, visitId, visitorId and date fields; pagination and field projections on lists.
- Back up PostgreSQL and periodically test restoration.
- Signed, time-limited upload/download URLs; limit file type and size; validate uploaded assets.
- Audit records for important changes and report exports.
- Define photo retention, backup and deletion policies.
- Sizing example: 65 buildings x 10 photos = 650 photos per round; at about 2 MB each that is about 1.3 GB per round before compression.

## 15. Test areas
- Authentication: valid/invalid login, expired token, logout, refresh.
- Authorization: viewer cannot write; visitor cannot edit another user's visit; admin cannot edit a visit they do not own.
- Site/building: create, update, archive, relationships.
- Planned data: validation, retrieval, plan version changes.
- Visits: multiple visits per building; submitted history preserved.
- Equipment: quantities, units, validation, planned/actual calculation.
- GPS/photos: permission denial, poor accuracy, upload failure and retry.
- Offline sync: no network, partial sync, duplicate retry, conflict handling.
- Reports: correct totals, filters, workbook content, photo archive.
- Security: unauthorized requests, invalid payloads, file upload restrictions.