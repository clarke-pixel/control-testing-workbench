# Clarke's Control Testing Workbench – notes for Claude Code

@AGENTS.md

Internal web app for testing the design (TOD) and operating effectiveness (TOE) of controls at a London Market (re)insurer, including controls run by outsourced third parties. UK English everywhere: UI, code comments, reports.

## Core principle

**AI proposes, the human disposes.** AI output never changes a test conclusion without a human action.
- AI results live only in `ai*` columns (`Match.aiVerdict`, `EvidenceLink.status = SUGGESTED`, …).
- Statuses, exceptions, conclusions and reports are derived from human columns (`humanVerdict`, `decidedById`, …) only.
- Every AI call and every human decision is written to `AuditLog` (model, prompt version, tokens).
- A "satisfied" AI verdict needs at least one citation verified on the server (≥ 95% fuzzy match at the stated location); otherwise it is downgraded to `INSUFFICIENT_EVIDENCE` and flagged `CITATION_NOT_VERIFIED`.

## Stack (do not add dependencies without asking the user)

| Area | Choice |
|---|---|
| App | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind 4 |
| DB | Prisma 7 + SQLite via `@prisma/adapter-better-sqlite3`; schema kept Postgres-compatible |
| Storage | `StorageProvider` interface (`lib/storage`), local `./storage` implementation |
| AI | `@anthropic-ai/sdk`; model from `ANTHROPIC_MODEL` (never hardcoded); prompts in `lib/ai/prompts/` with a version string each |
| Validation | `zod` (v4) |
| Parsing | `pdfjs-dist` (PDF), `mammoth` (DOCX), `exceljs` (XLSX), `mailparser` (EML), `@kenjiuno/msgreader` (MSG); images and scans via Claude vision |
| Reports | `docx`, `exceljs`, Playwright HTML→PDF |
| Tests | `vitest`; `tsx` for scripts |
| Other approved | `@tanstack/react-virtual` (large tables), `cfb` (dev only: writes the .msg fixture) |

## Conventions

- **Next.js 16 differs from older versions.** Read `node_modules/next/dist/docs/` before using an unfamiliar API. Request APIs are async (`await cookies()`, `await params`). `cacheComponents` is **off** on purpose: all pages render dynamically per request.
- **No Prisma enums.** Enum-like fields are `String` columns validated by the Zod enums in `lib/domain/enums.ts`. Structured payloads use `Json`. No raw SQL.
- **Prisma client** is generated to `lib/generated/prisma` (git-ignored, generated on `npm install`). Import the client only via `lib/db.ts`.
- **AuditLog is append-only**: `lib/db.ts` refuses update/delete. Write entries with `audit()` from `lib/audit.ts`. Never log evidence content, to the console or to the audit log; log IDs and metadata only.
- **Users**: no authentication yet. `getCurrentUser()` / `requireUser()` in `lib/users.ts` read the user-switcher cookie. Every mutation must record the acting user.
- **Storage** keys are `<prefix>/<sha256>/<fileName>`; originals are write-once and chmod 0444. Never modify an original.
- **RCM headers** live only in `config/rcm-mapping.ts`. Sample-size defaults live in `config/sampling.ts` (seeded into the `sampling` setting, editable at runtime).
- **Dates** are shown as dd/mm/yyyy in UTC (`lib/format.ts`).
- **Status colours** always come with a text label or an icon (accessibility).
- **Secrets**: `ANTHROPIC_API_KEY` only in `.env.local`, server-side only (never `NEXT_PUBLIC_`).

## Layout

```
app/                 routes (server components) and server actions (app/actions)
components/          UI components
config/              rcm-mapping.ts, sampling.ts
lib/db.ts            Prisma client (append-only audit guard)
lib/audit.ts         audit() helper
lib/domain/enums.ts  Zod enums and UK display labels
lib/engagement.ts    assertEditable() – call at the start of every mutation (lock guard)
lib/rcm/             normalise.ts, parse.ts (validation + diff, pure), import.ts (versioned import)
lib/scripts/         test-script lifecycle (generate, regenerate, edit, approve, revise)
lib/ai/              client.ts (provider, AI on/off, cost), errors.ts, prompts/ (versioned)
lib/text/            word-level diff
lib/storage/         StorageProvider interface and local implementation
prisma/              schema, migrations, seed.ts
fixtures/            sample RCMs, population and synthetic evidence; data/rcm.ts is the source
scripts/             generate-fixtures.ts, lib/msg-writer.ts
tests/               vitest suites (fresh prisma/test.db per run)
```

## Commands

```bash
npm install            # also runs prisma generate
npm run setup          # install + migrate deploy + seed (first run)
npm run dev            # http://localhost:3000
npm test               # vitest (builds prisma/test.db from migrations)
npm run typecheck
npm run lint
npm run db:migrate     # create/apply a migration after editing schema.prisma
npm run db:seed        # idempotent: skips if users exist
npm run fixtures       # regenerate /fixtures (needs Playwright Chromium)
npm run ai:smoke       # LIVE: draft TOD+TOE for every control via the Claude API (costs money)
```

To reset the dev database: stop the dev server, delete `prisma/dev.db`, then run `npx prisma migrate deploy && npm run db:seed`. (`prisma migrate reset` refuses to run under an AI agent without explicit user consent.)

## Fixtures (London Insurance Co., fictitious)

| Control | Performer | Freq | Evidence fixture |
|---|---|---|---|
| FIN-01 bank rec | In-house | Monthly | Mar-26 PDF (compliant); Jun-26 scanned PDF (reviewed late: planted exception) |
| FIN-02 TPA bordereau rec | Harbour Claims Services (TPA) | Monthly (written "monthly") | XLSX rec; MSG approval whose attachment duplicates the XLSX |
| INV-01 valuation check | Meridian Example AM | Quarterly | EML with PDF attachment |
| ACT-01 reserving committee | In-house | Quarterly | DOCX minutes |
| SOX-01 journal approval | In-house, automated, ITGC reliance | Multiple-daily | PNG config screenshot; 412-row journal population |
| CLM-01 large-loss claims authority review | In-house | Monthly | none yet (Phase 2) |
| UW-01 underwriting authority check | In-house | Weekly | none yet (Phase 2) |

7 controls, 8 risks. No real bank or system vendor names are used. FIN-02 is on two RCM rows (R-02, R-03) to exercise repeated-row risk linking. `sample-rcm-invalid.xlsx` and `sample-rcm-v2.xlsx` support the Phase 1 validation and diff tests.

## Phase status

- [x] Phase 0 – Scaffold
- [x] Phase 1 – RCM import and test scripts (live AI check pending an API key in this environment)
- [ ] Phase 2 – Sampling and evidence upload
- [ ] Phase 3 – AI matching and review
- [ ] Phase 4 – Coverage, exceptions and sign-off
- [ ] Phase 5 – Reports
- [ ] Phase 6 – Hardening

## AI conventions

- Every call goes through `aiProvider()` (`lib/ai/client.ts`): it enforces the AI on/off setting and env config. Tests inject a fake with `setAiProvider()`; tests never call the live API.
- Calls use `client.beta.messages.parse` with `betaZodOutputFormat(schema)` (structured output, validated by Zod), adaptive thinking, explicit `effort`, server-side `fallbacks: "default"`, `maxRetries: 4`. Check `stop_reason` (`refusal`, `max_tokens`) before using output.
- Each prompt module in `lib/ai/prompts/` exports `PROMPT_VERSION`; bump it on any change to the prompt, template or schema. The version is stored on generated records and on the `AI_CALL` audit entry with model, tokens and cost (`config/ai-pricing.ts`).
- Semantic checks beyond the schema (e.g. TOD covers all four design aspects) live next to the prompt (`validateScript`) and are re-checked at approval.

## Script lifecycle

DRAFT (AI or manual, editable; regenerate replaces the draft in place, before/after in the audit log) → APPROVED by a Reviewer (read-only) → editing an approved script creates draft v+1; approving it marks the old one SUPERSEDED. RCM re-import: unchanged controls keep their scripts; changed controls get a new draft for re-approval.

## Decisions log

- RCM: a control linked to several risks appears on repeated rows (same Control ID). A repeated Control ID whose control fields differ is a validation error.
- Two optional RCM columns beyond the default list: `Risk Category` and `ITGC Reliance (Y/N)` (drives the automated-control sample override).
- Sampling: automated with ITGC reliance = 1 sample by default; no key-control override by default.
- RCM re-import creates new Control rows under a new RcmVersion; old versions stay for history. Only `rcmVersion.isCurrent` controls are editable.
- Approval requires the REVIEWER role. No extra segregation rule (a reviewer may approve a draft they edited) – revisit with real auth.
- Match is per sample × attribute; the evidence used is recorded via `Citation` rows (each citation → one evidence file and location).
