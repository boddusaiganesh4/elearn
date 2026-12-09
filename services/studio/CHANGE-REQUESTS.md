# Change requests (AI-2 studio)

Contract files were never edited. Each entry says what I did meanwhile.

## CR-1
- severity: normal
- affects: contracts/openapi/studio-api.yaml, schema `Class` (studio lane, learner lane if it generates types)
- problem: `Class` is `allOf: [CreateClass, {classCode, createdAt}]`, but `CreateClass` has `additionalProperties: false`. Under a strict JSON Schema validator no object with `classCode` can ever be a valid `Class`.
- proposal: remove `additionalProperties: false` from `CreateClass`, or make `Class` a standalone object that lists all fields.
- workaround: the API returns `{classCode, name, subject, grade, language, teacherName?, createdAt}`; tests validate the `CreateClass` fields and the two extra fields separately.

## CR-2
- severity: normal
- affects: studio-api.yaml (additive)
- problem: the brief's behaviour needs fields and routes the OpenAPI file does not list.
- proposal (all additive): (a) `ChapterProject.license` ({name, attribution?, redistributable}) and `ChapterProject.error` ({title, detail?, code?}) so the UI can show the licence warning and why a job failed; (b) optional body `{confirmRegenerate: boolean}` on `POST .../draft/generate` (regeneration replaces edits and ids, so it must be explicit); (c) `GET /v1/quota` (teacher route, proxies pipeline `/v1/quota`) for the Settings screen; (d) `422` and `404` responses on several routes (for example `PUT draft` already lists 422; `GET draft` 404 is listed).
- workaround: implemented exactly like that. Clients that ignore unknown fields are unaffected.

## CR-3
- severity: normal
- affects: Ref 02 section 5 (env var names), studio lane
- problem: `VITE_STUDIO_API_URL` and `VITE_STUDIO_TOKEN` assume a Vite build. This studio is a Next.js app (the platform runtime provided is Next.js plus Postgres), so Vite variables are not read.
- proposal: allow `NEXT_PUBLIC_STUDIO_API_URL` (empty means same origin) and `NEXT_PUBLIC_LEARNER_ORIGIN` (QR target, default http://localhost:5105) as the studio-web build-time names. `VITE_STUDIO_TOKEN` is not needed: the login screen is the only source of the token.
- workaround: as described, documented in `.env.example`.

## CR-4
- severity: normal
- affects: tools/stubs.py `studio-public`, studio lane acceptance
- problem: the brief says events for an unknown class are rejected with reason `unknown_class`, but the stub accepts any classCode. The handshake "3 accepted, then 3 duplicates" only holds if class `K7M2QX` (the code in events.example.json) exists in studio.
- proposal: either seed `K7M2QX` in the stub documentation or let studio's test create it (what I did).
- workaround: tests and the manual handshake insert class `K7M2QX` first.

## CR-5
- severity: high (for the integrator)
- affects: Ref 07 section 3 (stack and layout), whole studio lane
- problem: Ref 07 asks for Python/FastAPI/SQLite plus a separate Vite web app on ports 8102 and 5102. The sandbox for this build is a single Next.js 16 + PostgreSQL (Drizzle) project whose build and health check are fixed by the platform.
- proposal: accept the TypeScript implementation (API and web in one Next.js process, route paths unchanged under /v1), or re-host the same service logic in FastAPI later; the OpenAPI paths, headers, error codes and JSON shapes are identical either way.
- workaround: built as a Next.js app; port is `PORT` (3000 in the sandbox). Run behind a reverse proxy to expose 8102/5102 if needed.
