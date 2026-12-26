"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useClientValue } from "@/lib/use-client-value";
import {
  REGULAR_WEEKS,
  bestLineup,
  bestValue,
  gradeFor,
  playSeason,
  projectSeason,
  seededRandom,
  standings,
  type DemoPlayer,
  type Grade,
  type Slots,
} from "@/lib/demo/season";

const PLACES = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
const NOT_REAL = "Simulated season, not real results";
const PRIMARY = "min-h-11 bg-[#4B3DFF] hover:bg-[#3a2eff] text-white text-sm font-semibold px-5 rounded-lg transition";
const SECONDARY = "min-h-11 border border-white/15 hover:border-white/30 text-white text-sm font-semibold px-5 rounded-lg transition";
const CARD = "relative bg-[#1a1d23] border border-white/5 rounded-2xl p-4 lg:p-6";

const finishText = (place: number) =>
  ["Champions", "Lost in the final", "Lost in the semifinal", "Lost in the semifinal"][place - 1] ?? `Finished ${PLACES[place - 1]}`;

// ── Best finish and grade, kept on this device only ─────────────────────────
type Best = { grade: Grade | null; place: number | null };
const BEST_KEY = "fdg.try.best";

function readBest(): string | null {
  try {
    return localStorage.getItem(BEST_KEY);
  } catch {
    return null; // storage blocked
  }
}

function parseBest(raw: string | null): Best {
  try {
    const { grade, place } = JSON.parse(raw ?? "{}");
    return {
      grade: ["A", "B", "C", "D", "F"].includes(grade) ? grade : null,
      place: Number.isInteger(place) && place >= 1 && place <= 8 ? place : null,
    };
  } catch {
    return { grade: null, place: null };
  }
}

const better = <T,>(a: T | null, b: T | null) => (a == null ? b : b == null ? a : a < b ? a : b); // "A" < "B", 1st < 2nd

function bestText({ grade, place }: Best) {
  const finish = place && (place === 1 ? "champion" : `finished ${PLACES[place - 1]}`);
  return [finish, grade && `grade ${grade}`].filter(Boolean).join(", ");
}

export function DemoBest() {
  const text = bestText(parseBest(useClientValue(readBest, null)));
  return text ? <p className="text-gray-400 text-sm mt-1">Your best: <span className="text-white">{text}</span></p> : null;
}

// ── Results ─────────────────────────────────────────────────────────────────
export function DemoResults({
  picks,
  players,
  me,
  slots,
  onDraftAgain,
  children,
}: {
  picks: { pickNumber: number; teamIndex: number; playerId: number | null }[];
  players: DemoPlayer[];
  /** The viewer's team index. */
  me: number;
  slots: Slots;
  onDraftAgain: () => void;
  /** The drafted roster. */
  children: ReactNode;
}) {
  const topRef = useRef<HTMLDivElement | null>(null);
  const [seed, setSeed] = useState<number | null>(null);
  const [week, setWeek] = useState(1);

  const { lineups, projection, value } = useMemo(() => {
    const byId = new Map(players.map((p) => [p.id, p]));
    const drafted = picks.flatMap((p) => {
      const player = p.playerId == null ? undefined : byId.get(p.playerId);
      return player ? [{ pickNumber: p.pickNumber, team: p.teamIndex, player }] : [];
    });
    const lineups = Array.from({ length: 8 }, (_, t) =>
      bestLineup(drafted.filter((d) => d.team === t).map((d) => d.player), slots),
    );
    // Seeded from the draft itself, so one draft always gets one grade.
    const draftSeed = drafted.reduce((h, d) => (Math.imul(h, 31) + d.player.id) | 0, 7);
    return {
      lineups,
      projection: projectSeason(lineups, players, seededRandom(draftSeed)),
      value: bestValue(drafted.filter((d) => d.team === me)),
    };
  }, [picks, players, me, slots]);

  const season = useMemo(
    () => (seed == null ? null : playSeason(lineups, players, seededRandom(seed))),
    [seed, lineups, players],
  );

  const grade = gradeFor(projection.title[me]);
  const place = season?.place[me] ?? 8;
  // Weeks this team plays: the regular season, then the semifinal and final if it gets there.
  const lastWeek = !season ? 0 : place <= 2 ? REGULAR_WEEKS + 2 : place <= 4 ? REGULAR_WEEKS + 1 : REGULAR_WEEKS;
  const over = !!season && week >= lastWeek;

  const saved = parseBest(useClientValue(readBest, null));
  const best = JSON.stringify({ grade: better(saved.grade, grade), place: better(saved.place, over ? place : null) });
  useEffect(() => {
    try {
      localStorage.setItem(BEST_KEY, best);
    } catch {
      // storage blocked: the line still shows for this visit
    }
  }, [best]);

  // The draft ends far down the page on a phone, and Play it again sits below the new season's first week.
  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start" });
  }, [seed]);

  function play() {
    setSeed(Math.floor(Math.random() * 2 ** 32));
    setWeek(1);
  }

  const table = season && standings(season, week);
  const record = table && `${table.wins[me]}-${Math.min(week, REGULAR_WEEKS) - table.wins[me]}`;
  const teamName = (team: number) => (team === me ? "You" : `Team ${team + 1}`);

  return (
    <div ref={topRef} className="space-y-4 scroll-mt-4">
      {season && table && (
        <section aria-label="Your season" className={`${CARD} overflow-hidden`}>
          {over && place === 1 && <Confetti />}
          <div aria-live="polite">
            <WeekResult
              label={week <= REGULAR_WEEKS ? `Week ${week} of ${REGULAR_WEEKS}` : week === REGULAR_WEEKS + 1 ? "Semifinal" : "Final"}
              week={season.weeks[week - 1]}
              lineup={lineups[me]}
              me={me}
              teamName={teamName}
            />
            {over && (
              <div className="mt-4 text-center">
                <h3 className="text-3xl font-black text-[#36D7B7]">{finishText(place)}</h3>
                <p className="text-gray-300 text-sm mt-1">
                  {record} in the regular season
                  {place > 1 && `. Team ${season.place.indexOf(1) + 1} won the title`}
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {over ? (
              <>
                <button type="button" onClick={play} className={PRIMARY}>Play it again</button>
                <button
                  type="button"
                  onClick={() => shareCard({ grade, headline: finishText(place), record: record!, starters: lineups[me] })}
                  className={SECONDARY}
                >
                  Share
                </button>
                <button type="button" onClick={onDraftAgain} className={SECONDARY}>Draft again</button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setWeek(week + 1)} className={PRIMARY}>
                  {week < REGULAR_WEEKS ? "Next week" : week === REGULAR_WEEKS ? "Play the semifinal" : "Play the final"}
                </button>
                <button type="button" onClick={() => setWeek(lastWeek)} className={SECONDARY}>Skip to the end</button>
              </>
            )}
          </div>
          <Standings
            title="Standings"
            head={["W-L", "Points"]}
            rows={table.order.map((team) => ({
              team,
              cells: [`${table.wins[team]}-${Math.min(week, REGULAR_WEEKS) - table.wins[team]}`, String(table.points[team])],
            }))}
            me={me}
            teamName={teamName}
            note="The top 4 reach the semifinals."
          />
        </section>
      )}

      <section aria-label="Draft grade" className={CARD}>
        <div className="flex items-center gap-5">
          <p className={`text-7xl font-black leading-none ${grade === "D" || grade === "F" ? "text-[#F5B841]" : "text-[#36D7B7]"}`}>
            <span className="sr-only">Draft grade </span>
            {grade}
          </p>
          <div className="min-w-0">
            <h3 className="text-white font-bold text-lg">
              {projection.title[me]}% title chance
            </h3>
            <p className="text-gray-300 text-sm">
              Projected {PLACES[projection.order.indexOf(me)]} of 8, about {projection.weekly[me]} points a week
            </p>
          </div>
        </div>
        {value && (
          <p className="text-gray-300 text-sm mt-3">
            Best value: <span className="text-white font-semibold">{value.player.name}</span>, ranked #
            {value.player.overallRank} and yours at pick {value.pickNumber}.
          </p>
        )}
        {!season && (
          <div className="flex flex-wrap gap-2 mt-4">
            <button type="button" onClick={play} className={PRIMARY}>Play the season</button>
            <button type="button" onClick={onDraftAgain} className={SECONDARY}>Draft again</button>
          </div>
        )}
        <p className="text-gray-400 text-sm mt-3">Your best: <span className="text-white">{bestText(parseBest(best))}</span></p>
        <Standings
          title="Projected order"
          head={["Title", "Pts/week"]}
          rows={projection.order.map((team) => ({
            team,
            cells: [`${projection.title[team]}%`, String(projection.weekly[team])],
          }))}
          me={me}
          teamName={teamName}
          note={`${NOT_REAL}. From 1,000 seasons played with these teams.`}
        />
      </section>

      <section className={CARD}>
        <h3 className="text-[#36D7B7] font-bold px-3 lg:px-6">Your team</h3>
        {children}
      </section>
    </div>
  );
}

function WeekResult({
  label,
  week,
  lineup,
  me,
  teamName,
}: {
  label: string;
  week: ReturnType<typeof playSeason>["weeks"][number];
  lineup: DemoPlayer[];
  me: number;
  teamName: (team: number) => string;
}) {
  const game = week.games.find((g) => g.home === me || g.away === me)!;
  const them = game.home === me ? game.away : game.home;
  const won = game.winner === me;
  const top = [...lineup].sort((a, b) => week.points.get(b.id)! - week.points.get(a.id)!)[0];
  return (
    <div className="text-center">
      <p className="text-gray-400 text-sm">{label}</p>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 mt-2">
        <div>
          <p className="text-gray-300 text-sm">You</p>
          <p className={`text-4xl font-black tabular-nums ${won ? "text-white" : "text-gray-400"}`}>{week.scores[me]}</p>
        </div>
        <p className={`text-sm font-bold ${won ? "text-[#36D7B7]" : "text-gray-400"}`}>{won ? "Win" : "Loss"}</p>
        <div>
          <p className="text-gray-300 text-sm">{teamName(them)}</p>
          <p className={`text-4xl font-black tabular-nums ${won ? "text-gray-400" : "text-white"}`}>{week.scores[them]}</p>
        </div>
      </div>
      <p className="text-gray-300 text-sm mt-2">
        {week.scores[me] === week.scores[them] && "Level scores go to the team with more points this season. "}
        {top && `Top scorer: ${top.name}, ${week.points.get(top.id)} points`}
      </p>
      <p className="text-gray-400 text-xs mt-1">{NOT_REAL}</p>
    </div>
  );
}

function Standings({
  title,
  head,
  rows,
  me,
  teamName,
  note,
}: {
  title: string;
  head: [string, string];
  rows: { team: number; cells: [string, string] }[];
  me: number;
  teamName: (team: number) => string;
  note: string;
}) {
  return (
    <>
      <table className="w-full text-sm mt-4 tabular-nums">
        <caption className="text-left text-white font-semibold pb-1">{title}</caption>
        <thead>
          <tr className="text-gray-400 text-xs">
            <th scope="col" className="text-left font-medium py-1">Team</th>
            {head.map((h) => <th key={h} scope="col" className="text-right font-medium py-1 w-20">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ team, cells }, i) => (
            <tr key={team} className={`border-t border-white/5 ${team === me ? "text-[#36D7B7] font-semibold" : "text-gray-300"}`}>
              <th scope="row" className="text-left font-[inherit] py-1.5">
                <span className="inline-block w-6 text-gray-400">{i + 1}</span>
                {teamName(team)}
              </th>
              {cells.map((c, j) => <td key={j} className="text-right py-1.5">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-gray-400 text-xs mt-2">{note}</p>
    </>
  );
}

function Confetti() {
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none motion-reduce:hidden">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className="demo-confetti absolute top-0 w-2 h-3 rounded-[1px]"
          style={{
            left: `${(i * 37) % 100}%`,
            background: ["#36D7B7", "#4B3DFF", "#9b91ff", "#ffffff"][i % 4],
            animationDelay: `${(i % 7) * 70}ms`,
          }}
        />
      ))}
    </div>
  );
}

// ── Share picture, drawn here and never uploaded ────────────────────────────
async function shareCard({
  grade,
  headline,
  record,
  starters,
}: {
  grade: Grade;
  headline: string;
  record: string;
  starters: DemoPlayer[];
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const family = getComputedStyle(document.body).fontFamily;
  const text = (s: string, x: number, y: number, size: number, color: string, weight = 700) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  };
  ctx.fillStyle = "#181b22";
  ctx.fillRect(0, 0, 1080, 1350);
  text("Disc Fantasy mock draft", 80, 120, 40, "#9ca3af", 600);
  text(headline, 80, 250, 96, "#ffffff", 900);
  text(`${record} in the regular season`, 80, 325, 44, "#d1d5db", 500);
  text(grade, 80, 590, 260, "#36D7B7", 900);
  text("draft grade", 330, 585, 44, "#d1d5db", 500);
  text("Starters", 80, 720, 40, "#9ca3af", 600);
  starters.forEach((p, i) => {
    const y = 795 + i * 72;
    text(p.division, 80, y, 32, p.division === "MPO" ? "#9b91ff" : "#36D7B7");
    text(p.name, 190, y, 46, "#ffffff", 600);
  });
  text(NOT_REAL, 80, 1285, 34, "#9ca3af", 500);

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) return;
  const file = new File([blob], "mock-draft.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return; // they closed the sheet
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
