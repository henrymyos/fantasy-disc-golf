import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createTournament, finalizeWeekScores, advanceWeek } from "@/actions/scoring";
import { setWaiversLocked, processWaivers } from "@/actions/rosters";
import { EnterResultsForm } from "./enter-results-form";
import { selectAllRows } from "@/lib/supabase/select-all";
import { getLeagueSchedule } from "@/lib/league-schedule";

export default async function ScoringPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: league } = await supabase
    .from("leagues")
    .select("id, commissioner_id, current_week, name, waivers_locked")
    .eq("id", Number(id))
    .single();

  if (!league) notFound();
  if (league.commissioner_id !== user.id) redirect(`/league/${id}`);

  const { data: tournaments } = await supabase
    .from("tournaments")
    .select("id, name, week")
    .order("week", { ascending: false });

  const allPlayers = await selectAllRows(() =>
    supabase
      .from("players")
      .select("id, name, division, pdga_number, avatar_url")
      .order("name"),
  );

  // The league's current week maps to its Nth SELECTED event — not to the
  // global tournaments.week counter, which belongs to the import and points at
  // a different event entirely.
  const leagueSchedule = await getLeagueSchedule(supabase, Number(id));
  const currentWeekIds = new Set(
    leagueSchedule?.weeks.find((w) => w.week === league.current_week)?.tournamentIds ?? [],
  );
  const currentWeekTournaments = (tournaments ?? []).filter((t) => currentWeekIds.has(t.id));

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-[#1a1d23] rounded-2xl p-5 border border-white/5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-white text-lg">Commissioner Panel</h2>
            <p className="text-gray-400 text-sm">Week {league.current_week}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {/* Create tournament */}
          <form
            action={async (formData: FormData) => {
              "use server";
              const name = formData.get("tournamentName") as string;
              await createTournament(Number(id), name, league.current_week);
            }}
            className="flex gap-2"
          >
            <input aria-label="Tournament name"
              name="tournamentName"
              required
              placeholder="Tournament name..."
              className="bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-[#4B3DFF] w-52"
            />
            <button
              type="submit"
              className="bg-[#4B3DFF] hover:bg-[#3a2ee0] text-white text-sm font-semibold px-4 py-2 rounded-lg transition"
            >
              Add Tournament
            </button>
          </form>

          {/* Finalize week */}
          <form action={finalizeWeekScores.bind(null, Number(id), league.current_week)}>
            <button
              type="submit"
              className="bg-[#36D7B7] hover:bg-[#2bc4a6] text-black font-bold text-sm px-4 py-2 rounded-lg transition"
            >
              Finalize Week {league.current_week} Scores
            </button>
          </form>

          {/* Advance week */}
          <form action={advanceWeek.bind(null, Number(id))}>
            <button
              type="submit"
              className="border border-white/10 hover:border-white/20 text-gray-300 text-sm font-medium px-4 py-2 rounded-lg transition"
            >
              Advance to Week {league.current_week + 1}
            </button>
          </form>

          {/* Waivers */}
          {league.waivers_locked ? (
            <>
              <form action={processWaivers.bind(null, Number(id))}>
                <button
                  type="submit"
                  className="bg-yellow-400 hover:bg-yellow-300 text-black font-bold text-sm px-4 py-2 rounded-lg transition"
                >
                  Process Waivers
                </button>
              </form>
              <form action={setWaiversLocked.bind(null, Number(id), false)}>
                <button
                  type="submit"
                  className="border border-white/10 hover:border-white/20 text-gray-300 text-sm font-medium px-4 py-2 rounded-lg transition"
                >
                  Cancel Waivers
                </button>
              </form>
            </>
          ) : (
            <form action={setWaiversLocked.bind(null, Number(id), true)}>
              <button
                type="submit"
                className="border border-yellow-400/40 text-yellow-300 hover:text-white hover:border-yellow-300 text-sm font-medium px-4 py-2 rounded-lg transition"
              >
                Start Waiver Period
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Tournaments this week */}
      {currentWeekTournaments.map((tournament) => (
        <div key={tournament.id} className="bg-[#1a1d23] rounded-2xl p-5 border border-white/5">
          <h3 className="font-semibold text-white mb-4">{tournament.name} — Week {tournament.week}</h3>
          <EnterResultsForm
            leagueId={Number(id)}
            tournamentId={tournament.id}
            players={allPlayers ?? []}
          />
        </div>
      ))}

      {currentWeekTournaments.length === 0 && (
        <div className="bg-[#1a1d23] rounded-2xl p-8 border border-white/5 text-center">
          <p className="text-gray-400 text-sm">Add a tournament above to start entering results</p>
        </div>
      )}

      {/* Past tournaments */}
      {(tournaments ?? []).filter((t) => t.week < league.current_week).length > 0 && (
        <div className="bg-[#1a1d23] rounded-2xl p-5 border border-white/5">
          <h3 className="font-semibold text-white mb-4">Past Tournaments</h3>
          <div className="space-y-2">
            {(tournaments ?? [])
              .filter((t) => t.week < league.current_week)
              .map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                  <p className="text-gray-300 text-sm">{t.name}</p>
                  <span className="text-gray-400 text-xs">Week {t.week}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

