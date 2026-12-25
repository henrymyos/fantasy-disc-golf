import { test } from "node:test";
import assert from "node:assert/strict";
import players from "@/lib/demo/players.json";
import { mockBotPick, mockTeamIndexForPick } from "@/lib/mock-draft-types";

type P = { id: number; division: "MPO" | "FPO" };
const pool = players as P[];
const settings = { mpoStarters: 4, fpoStarters: 2, rosterSize: 8 };

test("a full 8-team demo draft fills every lineup without repeats", () => {
  // Always-first through always-reach, so no weight branch can break a roster.
  for (const roll of [0, 0.8, 0.95, 0.99]) {
    const rosters: P[][] = Array.from({ length: 8 }, () => []);
    let available = pool;
    for (let i = 0; i < 64; i++) {
      const team = rosters[mockTeamIndexForPick(i, 8)];
      const id = mockBotPick(team, available, settings, () => roll);
      const player = available.find((p) => p.id === id);
      assert.ok(player, `pick ${i + 1} is an available player`);
      team.push(player);
      available = available.filter((p) => p.id !== id);
    }
    for (const team of rosters) {
      assert.equal(team.filter((p) => p.division === "MPO").length, 5);
      assert.equal(team.filter((p) => p.division === "FPO").length, 3);
    }
  }
});

test("bot takes the best player left, and skips a full division", () => {
  const available: P[] = [{ id: 1, division: "FPO" }, { id: 2, division: "MPO" }];
  assert.equal(mockBotPick([], available, settings, () => 0), 1);
  const fpoFull: P[] = [7, 8, 9].map((id) => ({ id, division: "FPO" }));
  assert.equal(mockBotPick(fpoFull, available, settings, () => 0), 2);
  // Only a full division is left: still picks. Nobody left: no pick.
  assert.equal(mockBotPick(fpoFull, [available[0]], settings, () => 0.99), 1);
  assert.equal(mockBotPick([], [], settings, () => 0), undefined);
});

test("the public player file holds only names, divisions and ranks", () => {
  assert.equal(new Set(players.map((p) => p.id)).size, players.length);
  for (const p of players) {
    assert.deepEqual(Object.keys(p).sort(), ["division", "id", "name", "overallRank", "worldRanking"]);
  }
});
