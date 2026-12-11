/**
 * AUTO-GENERATED TEST STUB — JerkAI-MCP Contract
 * PRD Target: Per-User Coverage Scoping (Slice 4)
 *
 * DO NOT EDIT test names, AC IDs, or stub assertions during implementation.
 * Implementation code must be written to satisfy these stubs.
 * Editing stubs to fit implementation triggers a blocking finding in jerkai-falsify-diff.
 *
 * Implementation-shape assumptions this stub builds against (PRD §3.3, §4):
 * - `src/caveats.ts` exports `NO_USER_CONFIGURED_CAVEAT` and
 *   `NO_READINGS_FOR_USER_CAVEAT` as strings.
 * - `src/db.ts` reads `MCP_USER_ID` (and `MCP_DATABASE_URL`) from
 *   `process.env` on every call, and calls `neon()` only when a canonical
 *   positive integer user id is configured.
 * - `TOOL_DESCRIPTION` states the scope with the phrase
 *   "one configured person's own readings" (OQ-5, AC-US8). The PRD gives the
 *   meaning but not exact words; this stub pins the PRD's own wording.
 *
 * `@neondatabase/serverless` is mocked pass-through: `neon` is a spy that
 * delegates to the real driver, so AC-US10 still reaches the real failure
 * path while AC-US1/AC-US2 can prove no connection was ever attempted.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@neondatabase/serverless", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@neondatabase/serverless")>();
  return { ...actual, neon: vi.fn(actual.neon) };
});

import { neon } from "@neondatabase/serverless";

import {
  COVERAGE_UNAVAILABLE_CAVEAT,
  NO_READINGS_FOR_USER_CAVEAT,
  NO_USER_CONFIGURED_CAVEAT,
} from "../../src/caveats.js";
import { COVERAGE_QUERY_SQL, getConfiguredUserId } from "../../src/db.js";
import {
  TOOL_DESCRIPTION,
  buildResult,
  handleListAvailableMetrics,
  type ListAvailableMetricsResult,
} from "../../src/tools/list-available-metrics.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const srcDir = join(repoRoot, "src");

const ENV_KEYS = ["MCP_USER_ID", "MCP_DATABASE_URL"] as const;
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  vi.mocked(neon).mockClear();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

/** AC-US1's Then, shared verbatim by AC-US2. */
function expectNoUserOutcome(result: ListAvailableMetricsResult): void {
  expect(vi.mocked(neon)).not.toHaveBeenCalled();

  expect(result.metrics.length).toBeGreaterThan(0);
  for (const entry of result.metrics) {
    expect(Object.is(entry.unit, null)).toBe(true);
    expect(Object.is(entry.earliestDay, null)).toBe(true);
    expect(Object.is(entry.latestDay, null)).toBe(true);
    expect(Object.is(entry.dayCount, null)).toBe(true);
    expect(Object.is(entry.gapDays, null)).toBe(true);
  }

  expect(typeof NO_USER_CONFIGURED_CAVEAT).toBe("string");
  expect(typeof NO_READINGS_FOR_USER_CAVEAT).toBe("string");
  expect(result.caveats).toContain(NO_USER_CONFIGURED_CAVEAT);
  expect(result.caveats).not.toContain(COVERAGE_UNAVAILABLE_CAVEAT);
  expect(result.caveats).not.toContain(NO_READINGS_FOR_USER_CAVEAT);
}

describe("AC-US1: no user configured, bare case", () => {
  it("never calls neon(), succeeds, and returns strictly null coverage with only the no-user caveat", async () => {
    delete process.env.MCP_USER_ID;
    process.env.MCP_DATABASE_URL = "postgres://user:placeholder@invalid.invalid/db"; // gitleaks:allow — fake value

    const response = await handleListAvailableMetrics({});

    expect((response as { isError?: boolean }).isError).not.toBe(true);
    expectNoUserOutcome(response.structuredContent);
  });

  it("behaves the same when MCP_DATABASE_URL is unset too (the unit tier's default)", async () => {
    delete process.env.MCP_USER_ID;
    delete process.env.MCP_DATABASE_URL;

    expectNoUserOutcome(await buildResult());
  });

  it("the no-user caveat says coverage was unavailable and never says the data store was unreachable", () => {
    expect(typeof NO_USER_CONFIGURED_CAVEAT).toBe("string");
    const text = String(NO_USER_CONFIGURED_CAVEAT).toLowerCase();
    expect(text).toContain("coverage");
    expect(text).toContain("unavailable");
    expect(text).not.toContain("could not be reached");
    expect(text).not.toContain("unreachable");
  });

  it("positive control: a falsy-dayCount derivation (!entry.dayCount) would raise the no-readings caveat here", async () => {
    delete process.env.MCP_USER_ID;
    delete process.env.MCP_DATABASE_URL;

    const result = await buildResult();

    // Every dayCount is null on this path, so `metrics.every((m) => !m.dayCount)`
    // is true: an implementation testing `!entry.dayCount` instead of
    // `entry.dayCount === 0` would emit NO_READINGS_FOR_USER_CAVEAT and fail
    // the not.toContain above. This proves that assertion can discriminate.
    expect(result.metrics.length).toBeGreaterThan(0);
    expect(result.metrics.every((entry) => !entry.dayCount)).toBe(true);
    expect(result.metrics.every((entry) => entry.dayCount === 0)).toBe(false);
  });
});

describe("AC-US2: malformed user id counts as unconfigured", () => {
  it.each(["", "0", "-1", "07", " 7", "7.0", "abc", "2147483648", "99999999999"])(
    "MCP_USER_ID=%j behaves exactly as AC-US1",
    async (value) => {
      process.env.MCP_USER_ID = value;
      process.env.MCP_DATABASE_URL = "postgres://user:placeholder@invalid.invalid/db"; // gitleaks:allow — fake value

      const response = await handleListAvailableMetrics({});

      expect((response as { isError?: boolean }).isError).not.toBe(true);
      expectNoUserOutcome(response.structuredContent);
    },
  );
});

describe("AC-US2: the int4 boundary", () => {
  it("accepts the largest int4 and rejects one above it", () => {
    process.env.MCP_USER_ID = "2147483647";
    expect(getConfiguredUserId()).toBe(2147483647);
    process.env.MCP_USER_ID = "2147483648";
    expect(getConfiguredUserId()).toBeNull();
  });
});

/**
 * AC-US6's guard over a SQL text. Returns every problem found; an empty list
 * means the text is scoped. Whitespace is collapsed and case folded first.
 */
function scopingProblems(sqlText: string): string[] {
  const sql = sqlText.replace(/\s+/g, " ").toLowerCase();
  const problems: string[] = [];

  const relations = [...sql.matchAll(/\b(?:from|join)\s+([a-z_][a-z0-9_."]*)/g)].map((match) => match[1]);
  if (relations.length === 0) problems.push("names no relation at all");
  for (const relation of relations) {
    if (relation !== "biometric_readings") problems.push(`names relation ${relation}`);
  }

  const tableReferences = (sql.match(/\bbiometric_readings\b/g) ?? []).length;
  const boundUserPredicates = (sql.match(/\buser_id\s*=\s*\$\d+/g) ?? []).length;
  if (boundUserPredicates === 0) problems.push("has no user_id = $n predicate");
  if (boundUserPredicates < tableReferences) {
    problems.push("references biometric_readings without its own user_id = $n predicate");
  }
  if (/\buser_id\s*=(?!\s*\$\d)/.test(sql)) problems.push("compares user_id to something other than a parameter");

  return problems;
}

describe("AC-US6: user predicate is bound", () => {
  it("the exported coverage query constrains user_id to a positional parameter and names only biometric_readings", () => {
    expect(scopingProblems(COVERAGE_QUERY_SQL)).toEqual([]);
  });

  it("positive control: an unscoped subquery over biometric_readings is reported as failing", () => {
    const unscopedSubquery = `
      select source, metric, count(*)::int as row_count
      from biometric_readings
      where user_id = $3
        and (source, metric) in (select source, metric from biometric_readings)
      group by source, metric`;
    expect(scopingProblems(unscopedSubquery)).not.toEqual([]);
  });

  it("positive control: a text containing join users is reported as failing", () => {
    const joinUsers = `
      select source, metric, count(*)::int as row_count
      from biometric_readings join users on users.id = biometric_readings.user_id
      where user_id = $3
      group by source, metric`;
    expect(scopingProblems(joinUsers)).not.toEqual([]);
  });

  it("positive control: the pre-slice unscoped query is reported as failing", () => {
    const preSlice = `
      select source, metric, count(*)::int as row_count
      from biometric_readings
      where (source, metric) in (select unnest($1::text[]), unnest($2::text[]))
      group by source, metric`;
    expect(scopingProblems(preSlice)).not.toEqual([]);
  });

  it("positive control: a user id spliced in as text is reported as failing", () => {
    const spliced = `
      select source, metric from biometric_readings
      where user_id = 7 and (source, metric) in (select unnest($1::text[]), unnest($2::text[]))`;
    expect(scopingProblems(spliced)).not.toEqual([]);
  });
});

describe("AC-US8: tool description names the scope", () => {
  it("states that coverage reflects one configured person's own readings", () => {
    expect(TOOL_DESCRIPTION).toContain("one configured person's own readings");
  });

  it("still carries both boundary phrases verbatim (AC-MF2)", () => {
    expect(TOOL_DESCRIPTION).toContain("no nutrition or energy-balance data");
    expect(TOOL_DESCRIPTION).toContain("states no cause");
  });

  it("claims nowhere that coverage is always null (AC-CV14a)", () => {
    expect(TOOL_DESCRIPTION.toLowerCase()).not.toContain("not available yet");
    expect(TOOL_DESCRIPTION.toLowerCase()).not.toContain("returned as null");
  });
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** Every process.env key a source text reads, by dot access, bracket access or destructuring. */
function envKeysRead(sourceText: string): Set<string> {
  const keys = new Set<string>();
  for (const match of sourceText.matchAll(/process\.env\.(\w+)/g)) keys.add(match[1] as string);
  for (const match of sourceText.matchAll(/process\.env\[\s*["'`](\w+)["'`]\s*\]/g)) keys.add(match[1] as string);
  for (const match of sourceText.matchAll(/\{([^}]*)\}\s*=\s*process\.env\b/g)) {
    for (const name of (match[1] as string).matchAll(/\b([A-Z_][A-Z0-9_]*)\b/g)) keys.add(name[1] as string);
  }
  return keys;
}

describe("AC-US9: environment reads narrowed, not opened", () => {
  it("src/db.ts reads exactly MCP_DATABASE_URL and MCP_USER_ID from process.env", () => {
    const dbSource = readFileSync(join(srcDir, "db.ts"), "utf8");
    expect(envKeysRead(dbSource)).toEqual(new Set(["MCP_DATABASE_URL", "MCP_USER_ID"]));
  });

  it("no other file under src/ reads either key", () => {
    const offences: string[] = [];
    for (const path of sourceFiles(srcDir)) {
      if (path === join(srcDir, "db.ts")) continue;
      const keys = envKeysRead(readFileSync(path, "utf8"));
      for (const key of ENV_KEYS) {
        if (keys.has(key)) offences.push(`${path.slice(repoRoot.length + 1)}: ${key}`);
      }
    }
    expect(offences).toEqual([]);
  });

  it("positive control: bracket access and destructuring are both detected", () => {
    expect(envKeysRead(`const a = process.env["MCP_USER_ID"];`).has("MCP_USER_ID")).toBe(true);
    expect(envKeysRead(`const { MCP_USER_ID } = process.env;`).has("MCP_USER_ID")).toBe(true);
  });
});

describe("AC-US10: failure-path tests still reach the failure path", () => {
  it("with a configured user and an unreachable store, neon() runs once and only the unavailable caveat is added", async () => {
    const secretMarker = "sk_test_marker_should_never_leak";
    process.env.MCP_USER_ID = "7";
    process.env.MCP_DATABASE_URL = `postgres://user:${secretMarker}@invalid.invalid/db`; // gitleaks:allow — fake marker, not a real credential
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const result = await buildResult();

      expect(vi.mocked(neon)).toHaveBeenCalledTimes(1);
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
      expect(result.caveats).toContain(COVERAGE_UNAVAILABLE_CAVEAT);
      expect(result.caveats).not.toContain(NO_USER_CONFIGURED_CAVEAT);
      expect(result.caveats).not.toContain(NO_READINGS_FOR_USER_CAVEAT);

      const loggedText = errorSpy.mock.calls.flat().map(String).join(" ");
      expect(loggedText).not.toContain(secretMarker);
      // Positive control: the marker is in MCP_DATABASE_URL, so a catch that
      // logged the connection string would put it in loggedText and fail above.
      expect(process.env.MCP_DATABASE_URL).toContain(secretMarker);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
