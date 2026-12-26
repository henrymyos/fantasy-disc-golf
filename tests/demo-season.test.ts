import { test } from "node:test";
import assert from "node:assert/strict";
import json from "@/lib/demo/players.json";
import { mockBotPick, mockTeamIndexForPick } from "@/lib/mock-draft-types";
import {
  bestLineup, bestValue, gradeFor, playSeason, seededRandom, standings, starterNeeds, weekPairs,
  type DemoPlayer,
} from "@/lib/demo/season";

const players = json as DemoPlayer[];
const slots = { MPO: 4, FPO: 2 };
const settings = { mpoStarters: 4, fpoStarters: 2, rosterSize: 8 };
type Style = "best" | "noFpo" | "random";

/** A full draft where `me` picks by style and everyone else is a bot. */
function draft(me: number, style: Style, random: () => number): DemoPlayer[][] {
  const teams: DemoPlayer[][] = Array.from({ length: 8 }, () => []);
  let left = [...players].sort((a, b) => a.overallRank! - b.overallRank!);
  for (let i = 0; i < 64; i++) {
    const team = mockTeamIndexForPick(i, 8);
    let id: number;
    if (team !== me) id = mockBotPick(teams[team], left, settings, random)!;
    else if (style === "noFpo") id = left.find((p) => p.division === "MPO")!.id;
    else if (style === "best") id = mockBotPick(teams[team], left, settings, () => 0)!;
    else {
      const room = left.filter((p) => teams[team].filter((t) => t.division === p.division).length < (p.division === "MPO" ? 5 : 3));
      id = room[Math.floor(random() * Math.min(40, room.length))].id;
    }
    teams[team].push(left.find((p) => p.id === id)!);
    left = left.filter((p) => p.id !== id);
  }
  return teams;
}
const lineups = (teams: DemoPlayer[][]) => teams.map((t) => bestLineup(t, slots));

test("the same seed plays the same season", () => {
  const teams = lineups(draft(0, "best", seededRandom(1)));
  assert.deepEqual(playSeason(teams, players, seededRandom(7)), playSeason(teams, players, seededRandom(7)));
  assert.notDeepEqual(playSeason(teams, players, seededRandom(7)), playSeason(teams, players, seededRandom(8)));
});

test("everyone plays seven different opponents, one a week", () => {
  const met = Array.from({ length: 8 }, () => new Set<number>());
  for (let w = 0; w < 7; w++) {
    const pairs = weekPairs(w);
    assert.equal(new Set(pairs.flat()).size, 8);
    for (const [a, b] of pairs) { met[a].add(b); met[b].add(a); }
  }
  met.forEach((m, team) => { assert.equal(m.size, 7); assert.ok(!m.has(team)); });
});

test("an empty starter slot scores 0 and the bench never counts", () => {
  const mpo = players.filter((p) => p.division === "MPO");
  assert.equal(bestLineup(mpo.slice(0, 8), slots).length, 4);
  const teams = [bestLineup(mpo.slice(0, 8), slots), [], ...lineups(draft(0, "best", seededRandom(2))).slice(2)];
  const season = playSeason(teams, players, seededRandom(3));
  for (const week of season.weeks) {
    assert.equal(week.scores[1], 0);
    assert.equal(week.scores[0], teams[0].reduce((sum, p) => sum + week.points.get(p.id)!, 0));
  }
});

test("places follow the bracket, and the table adds up", () => {
  const teams = lineups(draft(3, "best", seededRandom(4)));
  for (let seed = 0; seed < 50; seed++) {
    const { weeks, seeds, place } = playSeason(teams, players, seededRandom(seed));
    assert.equal(weeks.length, 9);
    assert.deepEqual([...place].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(place.indexOf(1), weeks[8].games[0].winner);
    assert.deepEqual(seeds.slice(4).map((t) => place[t]), [5, 6, 7, 8]);
    assert.equal(standings({ weeks }).wins.reduce((a, b) => a + b), 28);
  }
});

test("level scores go to the team with more points", () => {
  const same = players.filter((p) => p.division === "MPO").slice(0, 4);
  const season = playSeason(Array.from({ length: 8 }, () => same), players, () => 0.5);
  assert.deepEqual(season.weeks[0].games.map((g) => g.winner), season.weeks[0].games.map((g) => g.home));
  const { points, order } = standings(season);
  assert.equal(new Set(points).size, 1);
  assert.equal(order.length, 8);
});

test("drafting well wins more: title chances match the model", () => {
  const random = seededRandom(2026);
  const N = 1500;
  const title = (style: Style) => {
    let won = 0;
    for (let i = 0; i < N; i++) {
      won += playSeason(lineups(draft(i % 8, style, random)), players, random).place[i % 8] === 1 ? 1 : 0;
    }
    return (100 * won) / N;
  };
  for (const [style, expected] of [["best", 15], ["noFpo", 2], ["random", 1]] as const) {
    const got = title(style);
    assert.ok(Math.abs(got - expected) <= 4, `${style}: ${got.toFixed(1)}%, expected about ${expected}%`);
  }
});

test("grades", () => {
  assert.deepEqual([20, 19, 13, 12, 8, 7, 3, 2, 0].map(gradeFor), ["A", "B", "B", "C", "C", "D", "D", "F", "F"]);
});

test("the last picks must fill the empty starter slots", () => {
  const roster = (m: number, f: number) => [
    ...Array.from({ length: m }, () => ({ division: "MPO" as const })),
    ...Array.from({ length: f }, () => ({ division: "FPO" as const })),
  ];
  const at = (m: number, f: number) => starterNeeds(roster(m, f), slots, 8);
  assert.deepEqual(at(0, 0), { needs: { MPO: 4, FPO: 2 }, tight: false, mustDraft: null });
  assert.equal(at(5, 0).mustDraft, null); // three picks left, two needed
  assert.equal(at(6, 0).mustDraft, "FPO");
  assert.equal(at(6, 1).mustDraft, "FPO");
  assert.equal(at(2, 4).mustDraft, "MPO");
  assert.deepEqual(at(3, 2), { needs: { MPO: 1, FPO: 0 }, tight: false, mustDraft: null });
  assert.equal(at(5, 2).mustDraft, null);
  // Any order of picks that obeys the rule ends with a full lineup.
  for (let mask = 0; mask < 256; mask++) {
    const team: { division: "MPO" | "FPO" }[] = [];
    for (let i = 0; i < 8; i++) {
      team.push({ division: starterNeeds(team, slots, 8).mustDraft ?? (mask >> i & 1 ? "MPO" : "FPO") });
    }
    assert.deepEqual(starterNeeds(team, slots, 8).needs, { MPO: 0, FPO: 0 });
  }
});

test("best value is the biggest fall past overall rank", () => {
  const p = (overallRank: number | null) => ({ ...players[0], overallRank });
  assert.equal(bestValue([{ pickNumber: 1, player: p(1) }, { pickNumber: 20, player: p(12) }, { pickNumber: 30, player: p(28) }])?.pickNumber, 20);
  assert.equal(bestValue([{ pickNumber: 3, player: p(9) }, { pickNumber: 4, player: p(null) }]), null);
  assert.equal(bestValue([]), null);
});
