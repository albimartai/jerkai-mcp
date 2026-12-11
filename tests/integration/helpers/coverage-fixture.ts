import { neon } from "@neondatabase/serverless";

/**
 * Seed logic for the disposable-branch integration tier (PRD §4 "New files",
 * §0 item 6). Deliberately writes to `users` and `biometric_readings` — the
 * NFR-G read-only guard scopes itself to `src/db.ts`, the server's own runtime
 * connection path, precisely so this test harness can seed its own fixture
 * on the disposable branch (§6's NFR-G note: "the guard's job is the
 * server's own query path, not the test harness that seeds it"). No
 * teardown function: the disposable branch itself is destroyed wholesale
 * after CI's integration + smoke steps both run (scripts/ci/neon-branch.mjs
 * destroy), and `seedCoverageFixture` clears-and-reseeds its own two pairs
 * on every call, so repeated local runs stay idempotent without one. Never
 * run against anything but a disposable jerkai-mcp-ci branch.
 *
 * Per-User Coverage Scoping (Slice 4) §5.1–§5.2, §5.6: two users with fixed,
 * known ids, so the integration step and the separately spawned smoke server
 * agree on who A is without discovering it at runtime (CI sets
 * `MCP_USER_ID` to `FIXTURE_USER_A_ID`'s value). B's rows are chosen so that
 * every coverage field A would see changes if B's rows leaked in: a day
 * before A's range, a day after it, a day A also has, and a different unit.
 * Seeding runs after jerkai's migrations, so the single-user guard in
 * migration 1786637399180 never sees two users (§5.3). Idempotent: users are
 * inserted with `on conflict (id) do nothing`, and the fixture's pairs are
 * cleared for every user before reseeding, so neither `users.id` nor
 * `(user_id, source, metric, reading_date)` uniqueness is ever violated.
 */

/** User A: the configured user in CI (`MCP_USER_ID`). Owns Slice 3's original recovery_score rows. */
export const FIXTURE_USER_A_ID = 9001;

/** User B: another user whose rows must never reach A's response. */
export const FIXTURE_USER_B_ID = 9002;

const UNIT = "%";
const USER_B_UNIT = "pct";
const WEIGHT_UNIT = "kg";

/** A known, deliberately gapped set of rows for (whoop, recovery_score): three consecutive days, a gap, then one more day. */
const RECOVERY_SCORE_ROWS: readonly { day: string; value: number }[] = [
  { day: "2026-01-01", value: 62 },
  { day: "2026-01-02", value: 58 },
  { day: "2026-01-03", value: 71 },
  { day: "2026-01-06", value: 65 },
];

const RECOVERY_SCORE_EARLIEST_DAY = "2026-01-01";
const RECOVERY_SCORE_LATEST_DAY = "2026-01-06";
const RECOVERY_SCORE_DAY_COUNT = RECOVERY_SCORE_ROWS.length;
// Jan 1 through Jan 6 inclusive is a 6-day span; 4 rows exist, so 2 days are gaps.
const RECOVERY_SCORE_GAP_DAYS = 2;

/**
 * B's (whoop, recovery_score) rows: one day before A's range, one day A also
 * has, one day after A's range, all in a unit other than A's (§5.1).
 */
const USER_B_RECOVERY_SCORE_ROWS: readonly { day: string; value: number }[] = [
  { day: "2025-12-31", value: 40 },
  { day: "2026-01-02", value: 45 },
  { day: "2026-01-09", value: 50 },
];

const USER_B_RECOVERY_SCORE_EARLIEST_DAY = "2025-12-31";
const USER_B_RECOVERY_SCORE_LATEST_DAY = "2026-01-09";
const USER_B_RECOVERY_SCORE_DAY_COUNT = USER_B_RECOVERY_SCORE_ROWS.length;
// Dec 31 through Jan 9 inclusive is a 10-day span; 3 rows exist, so 7 days are gaps.
const USER_B_RECOVERY_SCORE_GAP_DAYS = 7;

/** B's (fitdays, weight) rows; A has none, so A's weight stays the bare case (AC-US4, AC-CV2b). */
const USER_B_WEIGHT_ROWS: readonly { day: string; value: number }[] = [{ day: "2026-01-04", value: 80 }];

export type CoverageAggregateFixture = {
  dayCount: number;
  earliestDay: string;
  latestDay: string;
  gapDays: number;
  unit: string;
};

export type CoverageFixture = {
  /** User A's (whoop, recovery_score) aggregate — Slice 3's fixture, unchanged. */
  recoveryScore: CoverageAggregateFixture;
  userA: { id: number };
  userB: {
    id: number;
    recoveryScore: CoverageAggregateFixture;
    weight: { dayCount: number };
  };
};

function getClient() {
  const url = process.env.MCP_DATABASE_URL;
  if (!url) {
    throw new Error(
      "MCP_DATABASE_URL is not set; the integration fixture needs a writable disposable branch.",
    );
  }
  return neon(url);
}

/** Deletes any pre-existing rows, for every user, for the two pairs this fixture owns, so re-seeding is idempotent. */
async function clearFixturePairs(sql: ReturnType<typeof getClient>): Promise<void> {
  await sql`delete from biometric_readings where source = 'whoop' and metric = 'recovery_score'`;
  await sql`delete from biometric_readings where source = 'fitdays' and metric = 'weight'`;
}

/** Creates the two fixture users with their fixed ids, if they are not already there. */
async function ensureFixtureUsers(sql: ReturnType<typeof getClient>): Promise<void> {
  for (const [id, label] of [
    [FIXTURE_USER_A_ID, "a"],
    [FIXTURE_USER_B_ID, "b"],
  ] as const) {
    await sql`
      insert into users (id, name, email)
      values (${id}, ${`fixture user ${label}`}, ${`fixture-user-${label}@example.invalid`})
      on conflict (id) do nothing
    `;
  }
}

async function insertRows(
  sql: ReturnType<typeof getClient>,
  userId: number,
  source: string,
  metric: string,
  unit: string,
  rows: readonly { day: string; value: number }[],
): Promise<void> {
  for (const row of rows) {
    await sql`
      insert into biometric_readings (user_id, source, metric, reading_date, value, unit)
      values (${userId}, ${source}, ${metric}, ${row.day}, ${row.value}, ${unit})
    `;
  }
}

/**
 * Seeds user A's (whoop, recovery_score) with the gapped fixture above and
 * leaves A's (fitdays, weight) with zero rows — AC-CV2b's bare/entry case
 * (a metric registered before its first sync ever ran, FM-02). Seeds user B
 * with rows on both pairs that would change every one of A's values if the
 * user predicate were missing (AC-US3, AC-US4).
 */
export async function seedCoverageFixture(): Promise<CoverageFixture> {
  const sql = getClient();
  await ensureFixtureUsers(sql);
  await clearFixturePairs(sql);

  await insertRows(sql, FIXTURE_USER_A_ID, "whoop", "recovery_score", UNIT, RECOVERY_SCORE_ROWS);
  await insertRows(
    sql,
    FIXTURE_USER_B_ID,
    "whoop",
    "recovery_score",
    USER_B_UNIT,
    USER_B_RECOVERY_SCORE_ROWS,
  );
  await insertRows(sql, FIXTURE_USER_B_ID, "fitdays", "weight", WEIGHT_UNIT, USER_B_WEIGHT_ROWS);

  return {
    recoveryScore: {
      dayCount: RECOVERY_SCORE_DAY_COUNT,
      earliestDay: RECOVERY_SCORE_EARLIEST_DAY,
      latestDay: RECOVERY_SCORE_LATEST_DAY,
      gapDays: RECOVERY_SCORE_GAP_DAYS,
      unit: UNIT,
    },
    userA: { id: FIXTURE_USER_A_ID },
    userB: {
      id: FIXTURE_USER_B_ID,
      recoveryScore: {
        dayCount: USER_B_RECOVERY_SCORE_DAY_COUNT,
        earliestDay: USER_B_RECOVERY_SCORE_EARLIEST_DAY,
        latestDay: USER_B_RECOVERY_SCORE_LATEST_DAY,
        gapDays: USER_B_RECOVERY_SCORE_GAP_DAYS,
        unit: USER_B_UNIT,
      },
      weight: { dayCount: USER_B_WEIGHT_ROWS.length },
    },
  };
}
