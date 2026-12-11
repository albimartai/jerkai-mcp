/**
 * AUTO-GENERATED TEST STUB — JerkAI-MCP Contract
 * PRD Target: Per-User Coverage Scoping (Slice 4)
 *
 * DO NOT EDIT test names, AC IDs, or stub assertions during implementation.
 * Implementation code must be written to satisfy these stubs.
 * Editing stubs to fit implementation triggers a blocking finding in jerkai-falsify-diff.
 *
 * Tier: Integration — disposable Neon branch (PRD §7). Seeds the shared
 * two-user fixture in `beforeAll` (§5.6) and switches `MCP_USER_ID` per test,
 * restoring the caller's value afterwards, so AC-CV1/CV2b/CV13 in
 * coverage.test.ts and AC-CV9 in the smoke step still see user A.
 *
 * Implementation-shape assumption: `src/caveats.ts` exports
 * `NO_USER_CONFIGURED_CAVEAT` and `NO_READINGS_FOR_USER_CAVEAT` (PRD §3.3),
 * and `src/db.ts` reads `MCP_USER_ID` from `process.env` on every call, never
 * once at import time.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { NO_READINGS_FOR_USER_CAVEAT, NO_USER_CONFIGURED_CAVEAT } from "../../src/caveats.js";
import { buildResult } from "../../src/tools/list-available-metrics.js";
import type { CoverageFixture } from "./helpers/coverage-fixture.js";
import { FIXTURE_USER_A_ID, FIXTURE_USER_B_ID, seedCoverageFixture } from "./helpers/coverage-fixture.js";

/** A positive integer that owns no rows on the fixture branch (AC-US5). */
const USER_WITH_NO_ROWS_ID = 9999;

let fixture: CoverageFixture;
const originalUserId = process.env.MCP_USER_ID;

beforeAll(async () => {
  if (!process.env.MCP_DATABASE_URL) {
    throw new Error(
      "AC-US1b/AC-US3/AC-US4/AC-US5 (integration): MCP_DATABASE_URL must point at a " +
        "disposable jerkai-mcp-ci branch seeded by scripts/ci/neon-branch.mjs. Not set.",
    );
  }
  fixture = await seedCoverageFixture();
});

afterEach(() => {
  if (originalUserId === undefined) delete process.env.MCP_USER_ID;
  else process.env.MCP_USER_ID = originalUserId;
});

function useUser(id: number | undefined): void {
  if (id === undefined) delete process.env.MCP_USER_ID;
  else process.env.MCP_USER_ID = String(id);
}

function findEntry(
  metrics: Awaited<ReturnType<typeof buildResult>>["metrics"],
  source: string,
  metric: string,
) {
  return metrics.find((entry) => entry.source === source && entry.metric === metric);
}

describe("AC-US1b: fail closed against real data", () => {
  it("with MCP_USER_ID deleted, every coverage field is null even though A and B both have rows", async () => {
    useUser(undefined);

    const result = await buildResult();

    expect(result.metrics.length).toBeGreaterThan(0);
    for (const entry of result.metrics) {
      expect(entry.unit).toBeNull();
      expect(entry.earliestDay).toBeNull();
      expect(entry.latestDay).toBeNull();
      expect(entry.dayCount).toBeNull();
      expect(entry.gapDays).toBeNull();
    }
    expect(typeof NO_USER_CONFIGURED_CAVEAT).toBe("string");
    expect(typeof NO_READINGS_FOR_USER_CAVEAT).toBe("string");
    expect(result.caveats).toContain(NO_USER_CONFIGURED_CAVEAT);
    expect(result.caveats).not.toContain(NO_READINGS_FOR_USER_CAVEAT);
  });
});

describe("AC-US3: another user's rows never reach the response", () => {
  it("the fixture really seeds B with rows that would change every one of A's values (precondition)", () => {
    expect(fixture.userA.id).toBe(FIXTURE_USER_A_ID);
    expect(fixture.userB.id).toBe(FIXTURE_USER_B_ID);
    expect(fixture.userB.recoveryScore.earliestDay < "2026-01-01").toBe(true);
    expect(fixture.userB.recoveryScore.latestDay > "2026-01-06").toBe(true);
    expect(fixture.userB.recoveryScore.unit).not.toBe("%");
    expect(fixture.userB.weight.dayCount).toBeGreaterThanOrEqual(1);
  });

  it("with MCP_USER_ID = A, (whoop, recovery_score) is exactly A's own aggregate", async () => {
    useUser(FIXTURE_USER_A_ID);

    const result = await buildResult();
    const entry = findEntry(result.metrics, "whoop", "recovery_score");

    expect(entry?.dayCount).toBe(4);
    expect(entry?.earliestDay).toBe("2026-01-01");
    expect(entry?.latestDay).toBe("2026-01-06");
    expect(entry?.gapDays).toBe(2);
    expect(entry?.unit).toBe("%");
    expect(
      result.caveats.some(
        (caveat) => caveat.includes("recovery_score") && caveat.includes("inconsistent recorded unit"),
      ),
    ).toBe(false);
    expect(typeof NO_READINGS_FOR_USER_CAVEAT).toBe("string");
    expect(result.caveats).not.toContain(NO_READINGS_FOR_USER_CAVEAT);
  });

  it("positive control: with MCP_USER_ID = B, the same branch returns B's own aggregate", async () => {
    useUser(FIXTURE_USER_B_ID);

    const result = await buildResult();
    const recovery = findEntry(result.metrics, "whoop", "recovery_score");
    const weight = findEntry(result.metrics, "fitdays", "weight");

    expect(recovery?.dayCount).toBe(fixture.userB.recoveryScore.dayCount);
    expect(recovery?.earliestDay).toBe(fixture.userB.recoveryScore.earliestDay);
    expect(recovery?.latestDay).toBe(fixture.userB.recoveryScore.latestDay);
    expect(recovery?.gapDays).toBe(fixture.userB.recoveryScore.gapDays);
    expect(recovery?.unit).toBe(fixture.userB.recoveryScore.unit);
    expect(weight?.dayCount).toBeGreaterThanOrEqual(1);
  });
});

describe("AC-US4: zero rows for A stays zero despite B's rows", () => {
  it("with MCP_USER_ID = A, (fitdays, weight) is dayCount 0 and null everywhere else", async () => {
    useUser(FIXTURE_USER_A_ID);

    const result = await buildResult();
    const entry = findEntry(result.metrics, "fitdays", "weight");

    expect(entry).toBeDefined();
    expect(Object.is(entry?.dayCount, 0)).toBe(true);
    expect(entry?.unit).toBeNull();
    expect(entry?.earliestDay).toBeNull();
    expect(entry?.latestDay).toBeNull();
    expect(entry?.gapDays).toBeNull();
  });
});

describe("AC-US5: a configured user with no readings at all", () => {
  it("returns dayCount 0 for every metric and adds the no-readings caveat", async () => {
    useUser(USER_WITH_NO_ROWS_ID);

    const result = await buildResult();

    expect(result.metrics.length).toBeGreaterThan(0);
    for (const entry of result.metrics) {
      expect(Object.is(entry.dayCount, 0)).toBe(true);
    }
    expect(typeof NO_READINGS_FOR_USER_CAVEAT).toBe("string");
    expect(result.caveats).toContain(NO_READINGS_FOR_USER_CAVEAT);
  });
});
