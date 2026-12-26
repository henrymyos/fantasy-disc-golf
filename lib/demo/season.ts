// The public mock draft's ending: a grade and a made-up season, all in the browser.
// Every random number comes from the generator passed in, so a seed always replays the same season.
import { getPointsForDivision } from "@/lib/scoring-constants";

type Division = "MPO" | "FPO";
export type DemoPlayer = {
  id: number;
  name: string;
  division: Division;
  worldRanking: number | null;
  overallRank: number | null;
};
export type Slots = Record<Division, number>;
/** Teams by draft slot, holding only the players who start. */
export type Lineups = DemoPlayer[][];

export type Game = { home: number; away: number; winner: number };
export type Week = { games: Game[]; scores: number[]; points: Map<number, number> };
export type Season = {
  /** Seven regular weeks, then the semifinals and the final. */
  weeks: Week[];
  /** Team indexes, first to last, after the regular season. */
  seeds: number[];
  /** Final place of each team, 1 to 8. */
  place: number[];
};
export type Grade = "A" | "B" | "C" | "D" | "F";

export const REGULAR_WEEKS = 7;
export const SEASONS = 1000;
// How strongly rank decides an event: the top MPO player wins about 11% of the time. A modelling choice, not a measured rate.
const RANK_WEIGHT = 1.1;
const DIVISIONS: Division[] = ["MPO", "FPO"];

/** mulberry32: small, fast, good enough for a game. */
export function seededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const count = (roster: { division: Division }[], division: Division) =>
  roster.filter((p) => p.division === division).length;

/** Starter slots still empty, and the one division the last picks must come from (null while there is a choice). */
export function starterNeeds(roster: { division: Division }[], slots: Slots, rosterSize: number) {
  const needs: Slots = {
    MPO: Math.max(0, slots.MPO - count(roster, "MPO")),
    FPO: Math.max(0, slots.FPO - count(roster, "FPO")),
  };
  const open = needs.MPO + needs.FPO;
  const tight = open > 0 && rosterSize - roster.length <= open;
  const mustDraft = tight && !needs.MPO ? "FPO" : tight && !needs.FPO ? "MPO" : null;
  return { needs, tight, mustDraft: mustDraft as Division | null };
}

/** Each division's players, best world ranking first. */
function byDivision(players: DemoPlayer[]): Record<Division, DemoPlayer[]> {
  const ranked = (d: Division) =>
    players
      .filter((p) => p.division === d)
      .sort((a, b) => (a.worldRanking ?? Infinity) - (b.worldRanking ?? Infinity));
  return { MPO: ranked("MPO"), FPO: ranked("FPO") };
}

/** The best starters a roster has. A slot nobody fills is simply missing, so it scores 0. */
export function bestLineup(roster: DemoPlayer[], slots: Slots): DemoPlayer[] {
  const ranked = byDivision(roster);
  return DIVISIONS.flatMap((d) => ranked[d].slice(0, slots[d]));
}

/** Who plays an event: how many per division, and the rank of each fantasy starter (0 = best). */
type Field = Record<Division, { size: number; starters: { id: number; rank: number }[] }>;

function fieldOf(players: DemoPlayer[], lineups: Lineups): Field {
  const ranked = byDivision(players);
  const started = new Set(lineups.flat().map((p) => p.id));
  const side = (d: Division) => ({
    size: ranked[d].length,
    starters: ranked[d].map((p, rank) => ({ id: p.id, rank })).filter((p) => started.has(p.id)),
  });
  return { MPO: side("MPO"), FPO: side("FPO") };
}

/** Points for every fantasy starter. The whole field plays, but only starters are looked up: one grade runs this 9,000 times. */
function playEvent(field: Field, random: () => number): Map<number, number> {
  const points = new Map<number, number>();
  for (const d of DIVISIONS) {
    const form = new Float64Array(field[d].size);
    for (let rank = 0; rank < form.length; rank++) {
      // Gumbel noise on a log-rank strength; the floor keeps log() finite when random() returns 0.
      form[rank] = -RANK_WEIGHT * Math.log(rank + 2) - Math.log(-Math.log(random() || Number.MIN_VALUE));
    }
    const sorted = form.slice().sort();
    for (const { id, rank } of field[d].starters) {
      points.set(id, getPointsForDivision(form.length - sorted.indexOf(form[rank]), d));
    }
  }
  return points;
}

/** Circle schedule for eight teams: over seven weeks everyone meets everyone once. */
export function weekPairs(week: number): [number, number][] {
  const r = Array.from({ length: 7 }, (_, i) => (i + week) % 7);
  return [[7, r[0]], [r[1], r[6]], [r[2], r[5]], [r[3], r[4]]];
}

/** Wins and points per team over the first `weeks` regular weeks, and the order they put the teams in. */
export function standings(season: Pick<Season, "weeks">, weeks = REGULAR_WEEKS) {
  const wins = Array<number>(8).fill(0);
  const points = Array<number>(8).fill(0);
  for (const week of season.weeks.slice(0, Math.min(weeks, REGULAR_WEEKS))) {
    week.scores.forEach((s, team) => (points[team] += s));
    for (const g of week.games) wins[g.winner]++;
  }
  const order = wins.map((_, team) => team).sort((a, b) => wins[b] - wins[a] || points[b] - points[a] || a - b);
  return { wins, points, order };
}

export function playSeason(lineups: Lineups, players: DemoPlayer[], random: () => number): Season {
  return runSeason(lineups, fieldOf(players, lineups), random);
}

function runSeason(lineups: Lineups, field: Field, random: () => number): Season {
  const totals = Array<number>(8).fill(0);
  const weeks: Week[] = [];
  const play = (pairs: [number, number][]) => {
    const points = playEvent(field, random);
    const scores = lineups.map((l) => l.reduce((sum, p) => sum + (points.get(p.id) ?? 0), 0));
    scores.forEach((s, team) => (totals[team] += s));
    // Level scores go to the team with more points so far.
    const games = pairs.map(([home, away]) => ({
      home,
      away,
      winner: (scores[home] - scores[away] || totals[home] - totals[away]) >= 0 ? home : away,
    }));
    weeks.push({ games, scores, points });
    return games.map((g) => g.winner);
  };

  for (let w = 0; w < REGULAR_WEEKS; w++) play(weekPairs(w));
  const { order: seeds } = standings({ weeks });
  const finalists = play([[seeds[0], seeds[3]], [seeds[1], seeds[2]]]);
  const [champion] = play([[finalists[0], finalists[1]]]);

  const place = Array<number>(8);
  [
    champion,
    ...finalists.filter((t) => t !== champion),
    ...seeds.filter((t) => !finalists.includes(t)), // beaten semifinalists are seeds 1-4, so they come next
  ].forEach((team, i) => (place[team] = i + 1));
  return { weeks, seeds, place };
}

export function gradeFor(titlePercent: number): Grade {
  return titlePercent >= 20 ? "A" : titlePercent >= 13 ? "B" : titlePercent >= 8 ? "C" : titlePercent >= 3 ? "D" : "F";
}

/** Title chance (whole percent) and average points a week for each team, plus the projected order. */
export function projectSeason(lineups: Lineups, players: DemoPlayer[], random: () => number, seasons = SEASONS) {
  const field = fieldOf(players, lineups);
  const titles = Array<number>(8).fill(0);
  const points = Array<number>(8).fill(0);
  for (let i = 0; i < seasons; i++) {
    const season = runSeason(lineups, field, random);
    titles[season.place.indexOf(1)]++;
    standings(season).points.forEach((p, team) => (points[team] += p));
  }
  const title = titles.map((t) => Math.round((100 * t) / seasons));
  const weekly = points.map((p) => Math.round(p / seasons / REGULAR_WEEKS));
  const order = title.map((_, team) => team).sort((a, b) => title[b] - title[a] || points[b] - points[a]);
  return { title, weekly, order };
}

/** The player who fell furthest past their overall rank, or null if nobody did. */
export function bestValue(picks: { pickNumber: number; player: DemoPlayer }[]) {
  const gap = (p: (typeof picks)[number]) => p.pickNumber - (p.player.overallRank ?? Infinity);
  const best = [...picks].sort((a, b) => gap(b) - gap(a))[0];
  return best && gap(best) > 0 ? best : null;
}
