// DB-free check of week finalization against a fake Supabase client. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { finalizeWeekScoresCore } from "@/lib/scoring-finalize";
import { fantasyPointsFromResult, resolveScoringRules } from "@/lib/scoring-rules";

type Query = { table: string; op: string; payload?: unknown; filters: Record<string, unknown>; single: boolean };

/** Chainable fake: every builder method returns itself; awaiting resolves rows from `tables`. */
function fakeAdmin(tables: Record<string, (q: Query) => unknown>) {
  const writes: Query[] = [];
  const from = (table: string) => {
    const q: Query = { table, op: "select", filters: {}, single: false };
    const b: Record<string, unknown> = {};
    const self = () => b;
    Object.assign(b, {
      select: self, order: self, limit: self, in: self,
      eq: (k: string, v: unknown) => { q.filters[k] = v; return b; },
      single: () => { q.single = true; return b; },
      maybeSingle: () => { q.single = true; return b; },
      update: (p: unknown) => { q.op = "update"; q.payload = p; return b; },
      upsert: (p: unknown) => { q.op = "upsert"; q.payload = p; return b; },
      then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => {
        if (q.op !== "select") writes.push(q);
        let data = q.op === "select" ? (tables[table]?.(q) ?? null) : null;
        if (q.single && Array.isArray(data)) data = data[0] ?? null;
        return Promise.resolve({ data, error: null }).then(ok, bad);
      },
    });
    return b;
  };
  return { admin: { from } as unknown as SupabaseClient<Database>, writes };
}

const result = (player_id: number, finishing_position: number) => ({
  player_id, finishing_position, hot_round_count: 0, bogey_free_count: 0, ace_count: 0,
  under_par_strokes: 0, over_par_strokes: 0, eagle_count: 0, players: { division: "MPO" },
});
const pts = (pos: number) => fantasyPointsFromResult(resolveScoringRules(null), { ...result(0, pos), division: "MPO" });

test("finalize scores live lineups, re-scores snapshotted ones, writes matchups + new snapshots", async () => {
  const { admin, writes } = fakeAdmin({
    leagues: () => ({ scoring_rules: null, mpo_starters: 1, fpo_starters: 1, selected_event_slugs: ["e1"], season_year: 2026, max_teams: 2 }),
    schedule_events: () => [{ slug: "e1", name: "Event One", start_date: "2026-03-01", end_date: "2026-03-03", pdga_event_id: 1, sort_order: 1, season_year: 2026 }],
    tournaments: () => [{ id: 10, name: "Event One", pdga_event_id: 1 }],
    tournament_results: () => [result(1, 1), result(2, 2), result(3, 3)],
    rosters: () => [
      { team_id: 100, player_id: 1, is_starter: true, lineup_order: 1, players: { division: "MPO" } },
      { team_id: 200, player_id: 2, is_starter: true, lineup_order: 1, players: { division: "MPO" } },
      { team_id: 200, player_id: 3, is_starter: false, lineup_order: null, players: { division: "MPO" } },
    ],
    // Team 200 already has a snapshot for this week that started player 3, not today's player 2.
    lineup_snapshots: (q) => (q.filters.team_id === 200 ? { lineup: { starters: [{ player_id: 3, slot: "MPO", order: 1 }], bench: [2] } } : null),
    matchups: () => [{ id: 7, team1_id: 100, team2_id: 200 }],
  });

  await finalizeWeekScoresCore(admin, 1, 1, { notify: false, recap: false });

  const matchupWrites = writes.filter((w) => w.table === "matchups");
  assert.equal(matchupWrites.length, 1);
  assert.equal(matchupWrites[0].filters.id, 7);
  const m = matchupWrites[0].payload as Record<string, unknown>;
  assert.equal(m.team1_score, pts(1));
  assert.equal(m.team2_score, pts(3));
  assert.equal(m.is_final, true);

  // Only the team without a snapshot gets one written; the historical one is left alone.
  const snapRows = writes.filter((w) => w.table === "lineup_snapshots").flatMap((w) => [w.payload].flat());
  assert.deepEqual(snapRows, [{ league_id: 1, team_id: 100, week: 1, lineup: { starters: [{ player_id: 1, slot: "MPO", order: 1 }], bench: [] } }]);
});
