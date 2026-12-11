# PRD: Per-User Coverage Scoping (Slice 4)

> Repo: `jerkai-mcp`. Target repo path once landed by the build session: `docs/prd/per-user-coverage-scoping.md`.
> **Id series:** `AC-US1`–`AC-US10`, plus `AC-US1b` (new two-letter prefix) and `NFR-L`–`NFR-O` (continuing this repo's
> lettered NFR series). Verified 2026-12-11 by grepping both repos (`src/`, `tests/`, `scripts/`, `docs/`,
> `lib/`, `migrations/`): no `AC-US*` exists in either repo; lettered NFRs in jerkai-mcp run `NFR-A`..`NFR-K`,
> and `NFR-K` is allocated-and-withdrawn (Slice 3 §0 item 6), so it is not reused.
> **Grounding:** jerkai-mcp at `5a74443` (main, 2026-08-07); jerkai at `bf10dd3` (main, 2026-09-15).
> **Written outside the vault.** This draft was authored in Claude Duet, which cannot reach the Obsidian
> Career vault. Every vault-side source the jerkai-spec stance normally reads (Build Failure Ledger, vault
> Definition of Ready & Done, Decision Log, Build PRD Template, Architecture & Data Model) is **unread** and
> is listed in §0 item 7 as unverified. No Decision Log id was cited as fact in the original draft; see the note after §0.1.

---

**0. Definition of Ready (DoR)**

1. **Albert's own `users.id` is known — not yet satisfied.** The read-only role cannot read `users`
   (its grant is `biometric_readings`, `whoop_workouts`, `sync_runs` only, per `.env.example:3-9`), so
   Albert looks the id up once with jerkai's own owner connection and keeps it out of every committed file:
   `psql "$DATABASE_URL" -c "select id from users where email = '<your sign-in email>';"` -- expect: exactly one row.
   Recorded only in his local `.env` and his MCP client config, never in the repo.
2. **The integration tier is broken today, independent of this slice — verified 2026-12-11.** jerkai
   migration `1786637399180_add-user-id-to-biometric-readings-manual-macro-entries-and-daily-targets.js:45-63`
   adds `biometric_readings.user_id integer not null references users(id)` and replaces the uniqueness
   constraint with `(user_id, source, metric, reading_date)`. CI's integration job applies jerkai `main`'s
   migrations (`.github/workflows/ci.yml` "Checkout jerkai", `scripts/ci/neon-branch.mjs:120-135`). The
   fixture inserts without `user_id` (`tests/integration/helpers/coverage-fixture.ts:68-73`). Reproduced on a
   local Postgres 16 with jerkai `bf10dd3`'s migrations applied: the fixture's insert fails with
   `null value in column "user_id" ... violates not-null constraint`. CI run history itself was **not**
   readable from this session; Albert can confirm with `gh run list --repo albimartai/jerkai-mcp --limit 5`.
   Repairing the fixture is this slice's own scope, not a gate.
3. **Unit baseline green — verified 2026-12-11.** `npx vitest run --project unit` at `5a74443`: 6 files,
   132 tests passed.
4. **Read-only role grants unchanged — commands carried, not the fact.** This slice requests no new grant.
   Neon-side state is not visible from a checkout; before merge Albert runs
   `psql "$MCP_DATABASE_URL" -c "select table_name, privilege_type from information_schema.role_table_grants where grantee='jerkai_mcp_ro';"`
   -- expect: 3 rows (biometric_readings, whoop_workouts, sync_runs), SELECT only, and no row for `users`.
5. **Registry impact identified.** None. This slice reads the existing filtered registry
   (`src/config.ts:57-58`) and does not re-pin `src/vendor/`. The upstream registry has moved on (see §2 and
   OQ-6); picking that up is Slice 5.
6. **Test approach known.** Existing harnesses only: Vitest `unit` and `integration` projects
   (`vitest.config.ts`) and `scripts/smoke-stdio.mjs`. No new harness, so no harness-first commit is owed.
7. **Unverified, vault-side (read before build if reachable):** the Build Failure Ledger's Promoted entries
   (FM ids below are cited from the shipped Slice 2/3 PRD text, not from the ledger); the vault Definition of
   Ready & Done (the repo annex `docs/definition-of-ready-and-done.md` was read instead); every Decision Log id
   (the ids quoted below are as cited in shipped repo files, not re-checked against the log); the Build PRD
   Template (Slice 3's shipped PRD was used as the structural exemplar).

**0.1 Decisions confirmed this session (2026-12-11) — logged**

> **Note (2026-12-11):** logged as `DL-2026-12-11-a`: a1 coverage is Albert's alone (§0.1a), a2 `MCP_USER_ID` (OQ-1), a3 fail closed plus the no-readings caveat (OQ-3, OQ-4), a4 RLS deferred (OQ-2). Albert confirmed a2-a4 as written.

- **(a) Coverage is Albert's alone.** In his words: "when i engage with the jerkai mcp server, it needs to
  provide data specific to me, not any other users." This makes per-user scoping the next slice, ahead of the
  roadmapped series tool, since the series tool would return values rather than counts.

**0.2 Open questions carrying defaults**

None block Ready except §0 item 1. Each default is checkable by a named AC.

- **OQ-1 (How the server knows who "me" is).** Default: a new, non-secret configuration value,
  `MCP_USER_ID`, holding Albert's `users.id`. Considered and rejected:
  (B) `MCP_USER_EMAIL` resolved through `users`, mirroring jerkai's `PRIMARY_USER_EMAIL` /
  `lib/primary-user.ts#resolvePrimaryUserId` and its "never a hardcoded id" rule (AC-MU10) — rejected because
  it needs a new grant on `users`, a table holding every user's email, which widens exactly the exposure this
  slice exists to close, and makes a second table part of AGENTS.md's narrowed exception;
  (C) a Postgres row-level-security policy on `jerkai_mcp_ro` alone — see OQ-2.
- **OQ-2 (Database-enforced isolation).** Default: not in this slice. An RLS policy restricting
  `jerkai_mcp_ro` to one `user_id` would make "never another user's rows" true even against a code
  regression, but it is DDL on jerkai's production database (jerkai's migrations or a manual step), must be
  mirrored on every disposable CI branch, and is a jerkai-side change. Filed as a named fast-follow
  ("RLS for jerkai_mcp_ro"). **This is the one default most worth Albert's explicit call**, since it trades
  build size against a stronger guarantee of decision (a).
- **OQ-3 (No user configured).** Default: fail closed. With `MCP_USER_ID` absent or not a canonical positive
  integer, no coverage query is issued at all, every coverage field is `null`, and a caveat says coverage was
  unavailable because no user is configured (AC-US1, AC-US2). Rejected: an unscoped fallback (contradicts
  decision (a)); `isError: true` (strictly worse than Slice 3 for a config gap, same reasoning as Slice 3 OQ-2).
- **OQ-4 (A configured id with no readings at all).** Default: honest zeros plus one caveat. If every
  registered metric returns `dayCount: 0`, the response adds a caveat saying the configured user has no
  readings for any metric here, so the id may be wrong (AC-US5). The server cannot check whether the id exists,
  by design (OQ-1).
- **OQ-5 (Tool description).** Default: `list_available_metrics`' description gains a statement that coverage
  reflects one configured person's own readings (AC-US8). The two Slice 1 boundary phrases stay verbatim.
- **OQ-6 (Withings and the multi-source scale metrics).** Default: separate Slice 5 PRD. Upstream
  `lib/dashboard/types.ts` (jerkai #34, 2026-08-27) changed `bodyFatPct`, `weight` and `leanBodyMass` to a
  `sources: ["fitdays", "withings"]` candidate list resolved once per user. Re-vendoring that file as-is would
  make `isMetricDefinition` (`src/config.ts:28-35`) silently drop all three metrics. Until Slice 5, those three
  keep reporting Fitdays-only coverage, labelled `source: "fitdays"` — narrower than the dashboard if Albert's
  scale is Withings, but not mislabelled.
- **OQ-7 (`whoop_workouts`, `sync_runs`).** Default: still not queried (Slice 3 OQ-5 unchanged). Both became
  per-user in jerkai's Whoop Multi-Tenancy migration; any later slice that reads them inherits NFR-L.

**1. Overview & Goal**

jerkai became multi-user after Slice 3 shipped: `biometric_readings` gained a required `user_id`
(§0 item 2), sign-in was extended to more than one email (jerkai #24), and Whoop and Withings connections
became per-user (jerkai #27, #33). Slice 3's coverage query (`src/db.ts:27-38`) has no user predicate, so
`list_available_metrics` now aggregates every user's readings into one set of counts, dates and units.

**Goals:**

1. Every coverage value describes Albert's readings and nobody else's.
2. With no user configured, the server reports nothing rather than everyone.
3. The integration tier runs green again against jerkai `main`'s schema, with a fixture that would catch a
   cross-user leak.

**2. What this slice is NOT**

- **NOT a registry re-pin or Withings support.** `src/vendor/` and `vendor.lock.json` are untouched (OQ-6).
- **NOT a new tool or a series tool.** The roadmap's gap-aware series tool comes after Slice 5.
- **NOT a change to `describe_metric`.** It reads no data and stays byte-for-byte unchanged (AC-CV10 still the
  regression proof).
- **NOT a new grant, table or credential.** `MCP_USER_ID` is configuration, not a secret; the role, its
  grants and `MCP_DATABASE_URL` are unchanged. `users` is never read (NFR-N).
- **NOT database-level isolation.** RLS is a jerkai-side fast-follow (OQ-2).
- **NOT a change to the output schema.** `MetricEntrySchema` and `OutputSchema` keep their exact keys
  (`src/tools/list-available-metrics.ts:33-67`); only values and caveats change.
- **NOT the jerkai-side cross-repo fast-follows still owed from Slice 3** (`jerkai/README.md:63` is still
  stale at `bf10dd3`; Slice 3 PRD §8 item 6(d)/(e)). They grow by one item here (§8 item 6) but are not done
  here.

**3. Scoping contract**

- **3.1 Configured user.** `MCP_USER_ID` is valid only as a canonical positive integer string (`"7"`;
  not `""`, `"0"`, `"-1"`, `"07"`, `" 7"`, `"7.0"`, `"abc"`). Anything else counts as not configured.
- **3.2 Which rows count.** A reading contributes to a metric's `unit`, `earliestDay`, `latestDay`,
  `dayCount` and `gapDays` if and only if its `user_id` equals the configured user. A row belonging to any
  other user never changes any field, including whether `unit` resolves or conflicts.
- **3.3 Outcomes per call.**

| Condition | Query issued | Coverage fields | Added caveat |
| --- | --- | --- | --- |
| `MCP_USER_ID` not configured (any `MCP_DATABASE_URL`) | no | all `null` | coverage unavailable, no user configured |
| configured, query fails | yes | all `null` | Slice 3's `COVERAGE_UNAVAILABLE_CAVEAT`, unchanged |
| configured, user has rows | yes | real, this user only | none new |
| configured, user has zero rows for every metric | yes | `dayCount: 0`, rest `null` | no readings for the configured user |

The two new caveats are exported from `src/caveats.ts` as `NO_USER_CONFIGURED_CAVEAT` and `NO_READINGS_FOR_USER_CAVEAT`, and every AC below asserts on them by identity (`toContain` / `not.toContain` on the constant), never by a guessed substring. `NO_USER_CONFIGURED_CAVEAT` must state that coverage was unavailable for this call (the words "coverage" and "unavailable" both appear — `tests/unit/list-available-metrics.test.ts:180-187`, AC-MF7a, asserts exactly that in the unit tier, where neither variable is set) and must not claim the data store could not be reached. `NO_READINGS_FOR_USER_CAVEAT` is added only when at least one metric is registered and every metric's `dayCount` is exactly `0`; a `null` `dayCount` never counts as zero (NFR-J), so the caveat never appears on the no-user or query-failure rows.

**4. Required reading & file budget**

Read before touching anything:

- `src/db.ts:27-38` — the one query; the predicate this slice scopes. `:59-65` — where `MCP_DATABASE_URL`
  is read; the never-throw boundary at `:74-101`.
- `src/tools/list-available-metrics.ts:101-115` — `deriveCoverage`, sole owner of the 0-vs-null distinction
  (NFR-J); `:140-166` — `buildResult`, which decides `coverageUnavailable`.
- `src/caveats.ts:48-62` — `COVERAGE_CAVEAT` must stay byte-identical (describe_metric carries it);
  `COVERAGE_UNAVAILABLE_CAVEAT`'s wording is about an unreachable store and does not fit the no-user case.
- `tests/unit/coverage.test.ts:164-171` — AC-CV7 asserts `src/db.ts` reads exactly `{MCP_DATABASE_URL}`.
  **This slice retires that one assertion** and replaces it with AC-US9. The file carries a DO-NOT-EDIT stub
  header (`:1-8`); this PRD is the authority for that single change and no other edit to the file.
- `tests/unit/coverage.test.ts:177-194` — AC-CV7's log-leak test calls the real `queryCoverage` and requires
  `null`. With no `MCP_USER_ID` in the unit tier, a no-user short-circuit would stop it reaching the driver's
  catch, so it would pass without exercising NFR-H.
- `tests/unit/coverage-db-failure.test.ts:17-20` — a wholesale `vi.mock` of `src/db.js` exposing exactly two
  exports (`COVERAGE_QUERY_SQL`, `queryCoverage`); any other `src/db.js` export that `buildResult` touches throws
  on access, turning all six AC-CV3/AC-CV7 tests in that file red.
- `tests/unit/list-available-metrics.test.ts:163-185` (AC-MF7a) and `tests/unit/coverage-db-failure.test.ts:25-75`
  (AC-CV3) — both assert on caveat text; neither is retired, both must stay green.
- `vitest.config.ts` — sets no `fileParallelism`, so integration files run concurrently by default.
- `tests/integration/coverage.test.ts:32-41` — its `beforeAll` requires `MCP_DATABASE_URL` only; AC-CV1/CV2b/CV13
  there now also depend on `MCP_USER_ID` naming the fixture's own user. The file is a DO-NOT-EDIT stub and is
  not edited.
- `scripts/smoke-stdio.mjs:33` — spawns the server with the parent's environment; `:152-170` — AC-CV9's exact
  expected values, which this slice keeps true for the fixture's owning user.
- jerkai `lib/dashboard/data.ts:90-110` — jerkai's own scoping precedent and its NFR-68 landmine: a subquery or
  CTE over `biometric_readings` that is not itself scoped leaks across users even when the outer select is.
- jerkai migrations `1783629665741_create-authjs-tables.js` (`users.id` is `serial`) and `1786637399180_...`
  (§0 item 2).

Budget — mutate only:

| File | Why |
| --- | --- |
| `src/db.ts` | read `MCP_USER_ID`; scope the query (§3) |
| `src/tools/list-available-metrics.ts` | description (OQ-5); wire the §3.3 outcomes |
| `src/caveats.ts` | the two new caveats, exported as `NO_USER_CONFIGURED_CAVEAT` and `NO_READINGS_FOR_USER_CAVEAT` |
| `tests/unit/coverage.test.ts` | (1) AC-CV7 first assertion retired (AC-US9); (2) AC-CV7 "never logs the raw connection error" test: its setup also sets `MCP_USER_ID` to a valid id, saved and restored alongside `MCP_DATABASE_URL`, so it still reaches the driver. No other edit. |
| `tests/unit/coverage-db-failure.test.ts` | `vi.mock` factory only: add the new `src/db.ts` user-config export, stubbed to return a configured id, so AC-CV3/AC-CV7 stay on the query-failure path. No `it`/`expect` edit. |
| `tests/unit/user-scoping.test.ts` (new) | AC-US1, 2, 6, 8, 9, 10 |
| `tests/integration/helpers/coverage-fixture.ts` | two users, per-user rows (AC-US3, 4); exports `FIXTURE_USER_A_ID`, `FIXTURE_USER_B_ID` and B's expected `recoveryScore` aggregate |
| `tests/integration/user-scoping.test.ts` (new) | AC-US1b, 3, 4, 5 |
| `vitest.config.ts` | integration project only: integration files run serially (§5.6) |
| `.github/workflows/ci.yml` | `MCP_USER_ID` for the integration and smoke steps only |
| `.env.example`, `README.md`, `AGENTS.md`, `docs/context.md` | §8 item 4 |
| `CLAUDE.md` | add this PRD's import during build, drop it in the shipping PR |
| `docs/prd/per-user-coverage-scoping.md` (new) | the repo snapshot of this PRD |

Read-only: everything else, including `src/config.ts`, `src/schema-guards.ts`, `src/vendor/*`,
`src/tools/describe-metric.ts`, `scripts/smoke-stdio.mjs`, `scripts/ci/neon-branch.mjs`.

**5. Technical risks & implementation pitfalls**

- **5.1 A fixture that can't discriminate (FM-07).** If user B's rows don't change every coverage field
  user A would see, removing the user predicate leaves AC-US3 green. User B needs rows on days outside A's
  range, on a day A also has, and in a different unit.
- **5.2 Fixture and server disagreeing on who A is.** `users.id` is `serial`; the integration step seeds and
  the smoke step spawns a separate server process. Both must agree on A's id without discovering it at
  runtime from anything but the fixture's own known value.
- **5.3 The jerkai migration's single-user guard.** `1786637399180` aborts if `users` holds more than one row
  when it runs. CI runs migrations on a fresh branch before seeding, so this does not bite; seeding users before
  migrating would.
- **5.4 Precedence.** With neither variable set (the unit tier), the no-user outcome comes first and no
  connection is attempted. AC-MF7a stays green only because the new caveat carries "coverage" and "unavailable"
  (§3.3).
- **5.5 Zero vs null (NFR-J).** "No user configured" is `null` (no query ran), never `0`.
- **5.6 Shared fixture.** Two integration files now seed the same branch (the DO-NOT-EDIT
  `tests/integration/coverage.test.ts:33-41` and the new `user-scoping.test.ts`). Every integration file seeds in
  `beforeAll`, seeding is idempotent (re-running it never violates `(user_id, source, metric, reading_date)` or
  `users.id` uniqueness), and integration files run serially, so no file reads while another reseeds.

**6. Non-Functional Requirements (NFRs)**

- **NFR-L (Single-user coverage):** no value `list_available_metrics` returns is ever influenced by a
  `biometric_readings` row whose `user_id` differs from the configured user, and no coverage query is ever
  issued without a configured user.
- **NFR-M (Bound, never interpolated):** the configured user id reaches the database only as a bound query
  parameter, never as text spliced into SQL.
- **NFR-N (No identity reads):** this server never reads `users` or any other user-identity table, and the
  role's grant set is unchanged by this slice.
- **NFR-O (Single read point):** `MCP_USER_ID` is read from the environment in exactly one module, the same
  one that reads `MCP_DATABASE_URL`.
- Carried unchanged: NFR-A..NFR-D, NFR-E/F, NFR-G (read-only guard, `src/db.ts` scope), NFR-H (credential
  isolation, `raw_payload` never selected), NFR-I (failure degrades, never errors), NFR-J.

**7. Acceptance Criteria & Test Tiering Matrix**

- **AC-US1: No user configured — bare case** _[Unit]_ (FM-02)
  - Given `MCP_USER_ID` is unset and `MCP_DATABASE_URL` is set to any value,
  - When `list_available_metrics` is called,
  - Then `neon()` from `@neondatabase/serverless` (spied via `vi.mock`) is never called, the call succeeds,
    every coverage field of every metric is strictly `null` (`dayCount` is not `0`), and the caveats include one
    stating coverage was unavailable because no user is configured, which does not say the data store was
    unreachable, and do not include `COVERAGE_UNAVAILABLE_CAVEAT` or `NO_READINGS_FOR_USER_CAVEAT`. Positive
    control: a caveat derivation that tests `!entry.dayCount` instead of `entry.dayCount === 0` makes this AC fail.
- **AC-US1b: Fail closed against real data** _[Integration — disposable Neon branch]_
  - Given the AC-US3 branch (users A and B both have rows) and `MCP_USER_ID` deleted from `process.env` for
    this test only, restored afterwards,
  - When `buildResult()` runs,
  - Then every coverage field of every metric is `null` (`dayCount` is not `0`), the caveats include
    `NO_USER_CONFIGURED_CAVEAT`, and they do not include `NO_READINGS_FOR_USER_CAVEAT`.
- **AC-US2: Malformed user id counts as unconfigured** _[Unit]_
  - Given `MCP_USER_ID` is each of `""`, `"0"`, `"-1"`, `"07"`, `" 7"`, `"7.0"`, `"abc"` in turn,
  - When `list_available_metrics` is called,
  - Then each call behaves exactly as AC-US1.
- **AC-US3: Another user's rows never reach the response** _[Integration — disposable Neon branch]_ —
  **load-bearing.**
  - Given a branch with users A and B, A's `(whoop, recovery_score)` rows exactly as Slice 3's fixture
    (4 rows, 2026-01-01..2026-01-06, unit `%`), and B's `(whoop, recovery_score)` rows including a day before
    2026-01-01, a day after 2026-01-06, 2026-01-02, and a unit other than `%`, and `MCP_USER_ID` = A,
  - When `list_available_metrics` is called,
  - Then A's entry is `dayCount 4`, `earliestDay 2026-01-01`, `latestDay 2026-01-06`, `gapDays 2`, `unit "%"`,
    and no unit-conflict caveat names `recovery_score`, and the caveats do not include `NO_READINGS_FOR_USER_CAVEAT`
    (A has zero `(fitdays, weight)` rows on this branch, so a caveat raised on any single zero fails here),
    and, as a positive control on the same branch, with `MCP_USER_ID` = B, `(whoop, recovery_score)` equals the B
    aggregate the fixture exports (`fixture.userB.recoveryScore`: dayCount, earliestDay before 2026-01-01,
    latestDay after 2026-01-06, and a unit other than `%`), and `(fitdays, weight)` has `dayCount` ≥ 1.
    The same branch then serves AC-CV9 over stdio.
- **AC-US4: Zero rows for A stays zero despite B's rows** _[Integration]_
  - Given the AC-US3 branch, where A has no `(fitdays, weight)` rows and B has at least one,
  - When `list_available_metrics` is called with `MCP_USER_ID` = A,
  - Then `(fitdays, weight)` is `dayCount 0` and `null` for every other coverage field.
- **AC-US5: A configured user with no readings at all** _[Integration]_
  - Given the AC-US3 branch and `MCP_USER_ID` set to a positive integer that owns no rows,
  - When `list_available_metrics` is called,
  - Then every metric is `dayCount 0`, and the caveats include `NO_READINGS_FOR_USER_CAVEAT`.
- **AC-US6: User predicate is bound** _[Unit — string guard on the exported query text]_
  - Given the coverage query text exported from `src/db.ts`,
  - When it is inspected,
  - Then it constrains `user_id` to a positional parameter, every reference to `biometric_readings` in it is so
    constrained, and the only relation named after any `from` or `join` keyword is `biometric_readings`.
    Positive controls: a text with an unscoped subquery over `biometric_readings`, and a text containing
    `join users`, are each reported as failing.
- **AC-US7: AC-CV9 holds with another user's rows present** _[Smoke-stdio]_
  - Given the AC-US3 branch and the server spawned with `MCP_USER_ID` = A,
  - When the smoke script runs,
  - Then every existing smoke check passes unchanged, including AC-CV9's exact recovery-score values.
- **AC-US8: Tool description names the scope** _[Unit]_
  - Given `TOOL_DESCRIPTION`,
  - Then it states that coverage reflects one configured person's own readings, and still contains
    "no nutrition or energy-balance data" and "states no cause" verbatim (AC-MF2), with no sentence claiming
    coverage is always null (AC-CV14a).
- **AC-US9: Environment reads narrowed, not opened** _[Unit]_ — replaces AC-CV7's first assertion.
  - Given `src/db.ts`,
  - Then the set of `process.env` keys it reads is exactly `{MCP_DATABASE_URL, MCP_USER_ID}`, and no other file
    under `src/` reads either.

- **AC-US10: Failure-path tests still reach the failure path** _[Unit]_
  - Given `MCP_USER_ID="7"` and `MCP_DATABASE_URL` pointing at an unreachable host whose password is a secret
    marker string,
  - When `buildResult()` runs,
  - Then `neon()` is called exactly once (spied via a pass-through `vi.mock("@neondatabase/serverless")`), every
    coverage field is `null`, the caveats contain `COVERAGE_UNAVAILABLE_CAVEAT` and contain neither `NO_USER_CONFIGURED_CAVEAT` nor `NO_READINGS_FOR_USER_CAVEAT`, and
    no `console.error` argument contains the marker. Positive control: a catch that logs `MCP_DATABASE_URL` makes
    this AC fail.

**Coverage line:** NFR-L → AC-US1, 1b, 2, 3, 4, 7; NFR-M → AC-US6; NFR-N → AC-US6 (relation allow-list) plus §0 item 4; NFR-O → AC-US9;
NFR-H, NFR-I → AC-US10 (alongside AC-CV7 and AC-CV3, which stay on the query-failure path per §4's budget).
AC-US5 and AC-US8 carry OQ-4 and OQ-5 with no NFR mapping. No AC uses a user verb (FM-05).

**8. Definition of Done**

1. All 11 ACs pass under `npm test` and `npm run smoke` as tiered; every pre-existing unit, integration and
   smoke check stays green. The only stub changes are the three §4 names: the retired AC-CV7 assertion, the
   AC-CV7 log-leak test's env setup, and the `coverage-db-failure.test.ts` mock factory; no `it` or `expect` is
   edited.
2. The CI integration job is green against jerkai `main` (§0 item 2 repaired), with `MCP_USER_ID` set only on
   the integration and smoke steps, never on the unit step.
3. No grant, role, credential or jerkai schema change (NFR-N; §0 item 4 output recorded in the PR).
4. `.env.example` documents `MCP_USER_ID` (non-secret, Albert's `users.id`, how to look it up, never a real
   value committed). README, AGENTS.md and docs/context.md say coverage is per configured user and describe
   the no-user outcome; AGENTS.md's database exception still names one table and one query.
5. Albert's local MCP client config sets `MCP_USER_ID` (manual, after merge); a manual call shows his own
   coverage.
6. **Product-truth reconciliation flagged in the PR:** (a) decision (a) in §0.1 — logged as `DL-2026-12-11-a` (a1-a4);
   (b) FM-11, widened: jerkai-mcp now also depends on `biometric_readings.user_id`, which nothing in jerkai
   records — add it to the Slice 3 jerkai-side fast-follow alongside the still-stale `jerkai/README.md:63`;
   (c) fast-follows named: "RLS for jerkai_mcp_ro" (OQ-2) and Slice 5 "Multi-source scale registry re-pin"
   (OQ-6).
7. `CLAUDE.md` no longer imports this PRD after merge; `git status --porcelain` empty.

---

reconcile: 2026-12-11 — Applied [B1 (H/E, FM-08/FM-01: coverage-db-failure.test.ts mock factory and coverage.test.ts AC-CV7 log-leak setup admitted to the budget, with §4 reading pointers), B2 (C/G, FM-03/FM-07: AC-US10 keeps NFR-H/NFR-I on the real failure path), B3 (C, FM-03: AC-US1 driver spy plus AC-US1b integration fail-closed), B4 (G/H, FM-07/FM-08: vitest.config.ts integration files serial, §5.6 shared-fixture invariant)]; Overrides: [N1–N12 declined by Albert this pass, left open for a later reconciliation].

reconcile: 2026-12-11 — Applied [B-1 (G/I, FM-07/FM-05: AC-US6 relation allow-list with a join-users positive control, NFR-N remapped to AC-US6), B-2 (A, FM-02: AC-US3 asserts the no-readings caveat is absent), B-3 (E, FM-01: AC-US8 boundary phrase matches src/tools/list-available-metrics.ts:19, no period)] from the independent falsify pass; Overrides: [N-1..N-10 declined by Albert this pass, left open for a later reconciliation].

reconcile: 2026-12-11 — Applied [B1 (A, FM-03: NO_USER_CONFIGURED_CAVEAT / NO_READINGS_FOR_USER_CAVEAT named in §3.3 and asserted by identity; no-readings caveat asserted absent on the no-user and query-failure paths in AC-US1, AC-US1b, AC-US10, with a falsy-check positive control)] from independent falsify pass 2; Overrides: [N1–N11 declined by Albert this pass, left open for a later reconciliation].

reconcile: 2026-12-11 — Applied [N1 (A/G, FM-07: AC-US3 B-user positive control; fixture exports user ids and B's recoveryScore aggregate)] from independent falsify pass 3 (0 blocking); Overrides: [N2–N11 declined by Albert this pass, left open for a later reconciliation].
