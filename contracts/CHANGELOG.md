# Contracts changelog

All changes are additive within `1.x` (Ref 03 section 7). Consumers ignore unknown fields.

## 1.0.1 (2026-12-09), integrator round 1

Accepted change requests:

- **studio-api.yaml `Class`** (Studio CR-1): `Class` is now a standalone object. It was `allOf` over `CreateClass`, which has
  `additionalProperties: false`, so no object carrying `classCode` could validate.
- **studio-api.yaml `ChapterProject`** (Studio CR-2): optional `license` and `error`.
- **studio-api.yaml `POST .../draft/generate`** (Studio CR-2): optional body `{confirmRegenerate}`.
- **studio-api.yaml `GET /v1/quota`** (Studio CR-2): teacher route that proxies the pipeline quota.
- **Studio CR-3** (`NEXT_PUBLIC_*` instead of `VITE_*`) and **CR-5** (studio is one Next.js app on port 8102 with an embedded
  database): accepted as documented deviations. Paths, headers, codes and JSON shapes are unchanged.
- **Pipeline CR-2 to CR-5, Platform CR-2 to CR-6**: accepted as implementation notes (env var names, storage root directly in
  `DATA_DIR`, no disk cache in the tutor gateway, 429 returned at once, 413 on the gateway).
- **Pipeline CR-1** (figure media): accepted as is. A build looks the media up by `draft.draftId`; Studio keeps the id.

Rejected or deferred:

- **Learner CR-2** (`coreBytes` in the class index): deferred. The learner reads the small manifest to show "X to read, plus Y
  for audio".
- **Platform CR-1** (document more registry responses): documented in the registry README instead; behaviour is covered by tests.

Tooling fixes (no contract change): `tools/validate_contracts.py` builds `file://` URIs with `Path.as_uri()` so it works on Windows.
Golden fixtures are protected from line-ending conversion by `.gitattributes`; their hashes are byte-exact.

Known design limit: the registry stores packs by `chapterId` and `version` across **all** classes (Ref 02 section 6). Two classes
that use the same `chapterId` collide on publish (409). Use distinct chapter ids until a `v2` layout adds the class code.
