# Teacher studio (AI-2): studio-api and studio-web

One Next.js app. The API lives under `/v1/...` (exactly the paths of `contracts/openapi/studio-api.yaml`), the teacher web UI under `/`, `/classes/...`, `/commons`, `/settings`. Data is in PostgreSQL through Drizzle. The code sits in the app root (`src/`, `tests/`), the shared folders `contracts/`, `tools/`, `reference-snippets/` are unchanged read-only copies. See `HANDOFF.md` for decisions and `CHANGE-REQUESTS.md` for contract issues.

## Run
```bash
cp services/studio/.env.example .env      # keep DATABASE_URL
npm install
npx drizzle-kit push                      # create the studio_* tables
npm run build && npm run start            # PORT=3000 by default
curl localhost:3000/v1/health             # {"status":"ok"}
```
Open the app and sign in. Locally the first admin is `admin@elearn.local` / `elearn-admin` (printed on first start); set
`ADMIN_EMAIL` and `ADMIN_PASSWORD` to choose your own. Admins add people at `/admin`. Mail settings for "forgot password" are in
`.env.example` (Gmail works with an App Password).
Neighbours: pipeline `PIPELINE_URL` (8101) and registry `REGISTRY_URL` (8103). Until they exist, run `python3 tools/stubs.py registry` for registry reads. Tests use their own doubles.

## Test
```bash
python3 -m pip install -r tools/requirements.txt
python3 tools/validate_contracts.py
python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict
npx vitest run                            # API journey, state machine, locks, events, approve gate, publish, outline editor, flag filter
```

## Layout
- `src/app/v1/**`: route handlers (thin). `src/lib/service/*`: business rules. `src/lib/clients/*`: pipeline and registry clients (timeouts, retries on idempotent calls).
- `src/lib/service/draft-rules.ts`: pure save/approve rules (immutable ids and source text, flags may only be resolved, citations, term markers).
- `src/lib/scheduler.ts` (started by `src/instrumentation.ts`): polls pipeline jobs every 2 s, purges events older than 180 days daily. `GET .../chapters/{id}` also refreshes a running job.
- `src/components/*`, `src/app/**/page.tsx`: web UI (three panels: sources and outline, review canvas, output tiles). Strings are in `src/i18n/en.json`; the product name comes only from `contracts/brand.json`.

## Privacy
No learner id or question text is ever logged. Insights are aggregates only and never contain a learnerId. The studio sends nothing to any AI service.
