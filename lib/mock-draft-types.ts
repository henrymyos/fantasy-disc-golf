// Shared types + helpers for mock drafts. Kept out of the "use server" action
// file so we can export plain (non-async) values.

/** A single human-claimed seat in a shared mock draft. */
export type MockSeat = {
  userId: string;
  name: string;
  isHost?: boolean;
};

/** Map of teamIndex (as a string key) -> the human occupying that seat.
 *  Any team index not present is drafted by a bot. */
export type MockSeats = Record<string, MockSeat>;

/** Whether a 1-based round runs in reverse snake order. Rounds 1–2 are always
 *  normal; with third-round reversal on, rounds 3+ invert. Mirrors the board's
 *  isRoundReversed in components/mock-draft.tsx and lib/snake-order.ts. */
export function mockRoundReversed(round: number, thirdRoundReversal: boolean): boolean {
  let reversed = round % 2 === 0;
  if (thirdRoundReversal && round >= 3) reversed = !reversed;
  return reversed;
}

/**
 * Snake order: returns the 0-based team index that owns a given 0-based overall
 * pick index. Mirrors the client board's teamIndexForPick so the server and the
 * UI always agree on who is on the clock.
 */
export function mockTeamIndexForPick(
  pickIndex: number,
  numTeams: number,
  thirdRoundReversal = false,
): number {
  const round = Math.floor(pickIndex / numTeams) + 1; // 1-based
  const slot = pickIndex % numTeams;
  return mockRoundReversed(round, thirdRoundReversal) ? numTeams - 1 - slot : slot;
}

type BotPlayer = { id: number; division: "MPO" | "FPO" };

/**
 * Pick a player for the bot on the clock. Instead of blindly taking the top
 * overall-ranked player, the bot respects its target roster composition so it
 * doesn't (e.g.) draft 7 FPO when the lineup only fits 2.
 * Target = starters + bench split proportionally to the starter ratio
 * (so 4 MPO / 2 FPO starters with 4 bench slots → 7 MPO / 3 FPO total).
 * `available` must be sorted best first; `roster` is what the team already has.
 */
export function mockBotPick(
  roster: BotPlayer[],
  available: BotPlayer[],
  { mpoStarters, fpoStarters, rosterSize }: { mpoStarters: number; fpoStarters: number; rosterSize: number },
  random: () => number = Math.random,
): number | undefined {
  const mpoCount = roster.filter((p) => p.division === "MPO").length;
  const fpoCount = roster.filter((p) => p.division === "FPO").length;

  const totalStarters = mpoStarters + fpoStarters;
  const benchSize = Math.max(0, rosterSize - totalStarters);
  const benchMpo = totalStarters > 0 ? Math.round((benchSize * mpoStarters) / totalStarters) : 0;
  const mpoTarget = mpoStarters + benchMpo;
  const fpoTarget = fpoStarters + (benchSize - benchMpo);

  // Pool of available players whose division still has a slot. If both
  // divisions are already at target (rounding quirk) fall back to the full
  // list so the bot still makes a pick.
  const eligible = available.filter(
    (p) =>
      (p.division === "MPO" && mpoCount < mpoTarget) ||
      (p.division === "FPO" && fpoCount < fpoTarget),
  );
  const pool = eligible.length > 0 ? eligible : available;

  // Mostly take the top of the pool (75%), occasionally reach for #2-#4 so
  // mock drafts feel less robotic. Weights: 75 / 15 / 7 / 3.
  const r = random();
  const idx = r < 0.75 ? 0 : r < 0.9 ? 1 : r < 0.97 ? 2 : 3;
  return pool[Math.min(idx, pool.length - 1)]?.id;
}
