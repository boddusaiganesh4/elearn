# Teacher studio (AI-2): studio-api and studio-web

One Next.js app. The API lives under `/v1/...` (exactly the paths of `contracts/openapi/studio-api.yaml`), the teacher web UI under `/`, `/classes/...`, `/commons`, `/settings`, and the public pages under `/welcome`. Data is in PostgreSQL through Drizzle: an embedded one in `DATA_DIR/pgdata` by default, or a real server if you set `DATABASE_URL`. The app reads the shared `contracts/` and `design/` folders at the repository root. See `HANDOFF.md` for decisions and `CHANGE-REQUESTS.md` for contract issues.

## Run
Usually from the repository root with `npm start`. On its own:
```bash
cd services/studio
cp .env.example .env                      # optional: the defaults work locally
npm install
npm run build                             # again after every code change
npm run start -- -p 8102                  # migrations run by themselves on first use
curl localhost:8102/v1/health             # {"status":"ok"}
```
`NEXT_PUBLIC_*` values are baked in by `npm run build`. In particular `NEXT_PUBLIC_LEARNER_ORIGIN` is where the QR codes on the class
card and the printed handout point, so set it before building for a real school.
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

## Classes and subjects
The API keeps one class for each subject. The pages show subjects of the same grade and section as one class: `/` (classes by grade), `/class/6-a` (its subjects and students), `/classes/<code>` (one subject and its chapters). A student added on the class page is added to each subject the teacher teaches there.

## Layout
- `src/app/v1/**`: route handlers (thin). `src/lib/service/*`: business rules. `src/lib/clients/*`: pipeline and registry clients (timeouts, retries on idempotent calls).
- `src/lib/service/draft-rules.ts`: pure save/approve rules (immutable ids and source text, flags may only be resolved, citations, term markers).
- `src/lib/scheduler.ts` (started by `src/instrumentation.ts`): polls pipeline jobs every 2 s, purges events older than 180 days daily. `GET .../chapters/{id}` also refreshes a running job.
- `src/lib/metrics.ts`: request counters behind `GET /v1/metrics` (Prometheus text, no names, emails or ids).
- `src/components/*`, `src/app/**/page.tsx`: web UI. The chapter page has three panels (sources and outline, review canvas, workflow).
  `SourceViewer` shows the uploaded PDF page by page, `Preview` has the English switch, and
  `classes/[classCode]/chapters/[chapterId]/handout` is the printable handout (the same renderer as Preview, with print CSS). Strings are in `src/i18n/en.json`; the product name comes only from `contracts/brand.json`.

## Privacy
No learner id or question text is ever logged. Insights are aggregates only and never contain a learnerId. The studio sends nothing to any AI service.
