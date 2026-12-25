import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { landingPathForUser } from "@/lib/landing";
import boardShot from "@/public/demo/draft-board.png";
import teamShot from "@/public/demo/your-team.png";
import matchupShot from "@/public/demo/matchup.png";
import standingsShot from "@/public/demo/standings.png";

const STEPS = [
  {
    title: "Draft pros",
    body: "Each team drafts MPO (open) and FPO (women's) players, in a snake draft or an auction.",
  },
  {
    title: "Set a lineup each week",
    body: "Every league week is a real tournament. Start the players you think will do well, and trade or claim others as the season goes.",
  },
  {
    title: "Win your matchup",
    body: "You play one other team a week. Points come from the pros' PDGA results: where they finish, plus their birdies, eagles and aces. Bogeys cost points.",
  },
];

const FEATURES = [
  "Live draft room with a pick timer, and bots for empty seats",
  "Snake order, third-round reversal, or auction",
  "Scores and win chances that update while rounds are played",
  "Trades of players and draft picks, waivers, keepers",
  "Commissioner tools for scoring rules, schedule and playoffs",
  "League chat, weekly recaps, and phone notifications",
];

const SHOTS = [
  { src: boardShot, title: "Mock draft", alt: "Mock draft on a phone: the draft board on top, and the list of available players with Draft buttons below" },
  { src: teamShot, title: "Your drafted team", alt: "Results screen listing four MPO starters, two FPO starters and two bench players" },
  { src: matchupShot, title: "Weekly matchup", alt: "Live matchup between two teams with scores, projected totals and a win probability chart" },
  { src: standingsShot, title: "League standings", alt: "League page with this week's matchup and the standings" },
];

export default async function RootPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(await landingPathForUser(user.id));

  return (
    <div className="min-h-screen bg-[#0f1117] text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <header className="flex items-center justify-between py-4">
          <p className="text-xl font-black tracking-tight">
            <span className="text-[#8A80FF]">Disc</span> Fantasy
          </p>
          <Link
            href="/login"
            className="text-sm font-semibold text-gray-300 hover:text-white border border-white/15 hover:border-white/30 px-4 py-3 rounded-lg transition"
          >
            Sign in
          </Link>
        </header>

        <main>
          <section className="py-8 sm:py-14 max-w-2xl">
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-balance">
              Fantasy leagues for pro disc golf
            </h1>
            <p className="text-gray-300 text-lg mt-4">
              Draft the pros, set a lineup each week, and score points from their real tournament
              results.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-7">
              <Link
                href="/try"
                className="bg-[#36D7B7] hover:bg-[#2bc4a6] text-black font-bold text-center px-6 py-3.5 rounded-lg transition"
              >
                Try a mock draft
              </Link>
              <Link
                href="/signup?next=/league/new"
                className="border border-white/15 hover:border-white/30 text-white font-semibold text-center px-6 py-3.5 rounded-lg transition"
              >
                Create a league
              </Link>
            </div>
            <p className="text-gray-400 text-sm mt-3">
              The mock draft needs no account. It takes a few minutes against seven bots.
            </p>
          </section>

          <section aria-label="Screenshots" className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {SHOTS.map((s, i) => (
              <figure key={s.title}>
                <Image
                  src={s.src}
                  alt={s.alt}
                  preload={i < 2}
                  sizes="(max-width: 768px) 50vw, 240px"
                  className="w-full h-auto rounded-2xl border border-white/10"
                />
                <figcaption className="text-gray-400 text-sm mt-2">{s.title}</figcaption>
              </figure>
            ))}
          </section>

          <section className="py-12">
            <h2 className="text-2xl font-bold">How it works</h2>
            <ol className="grid gap-4 md:grid-cols-3 mt-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="bg-[#1a1d23] border border-white/5 rounded-2xl p-5">
                  <h3 className="font-semibold">
                    {i + 1}. {s.title}
                  </h3>
                  <p className="text-gray-400 text-sm mt-2">{s.body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="pb-12">
            <h2 className="text-2xl font-bold">What a league gets</h2>
            <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-3 mt-5 list-disc pl-5 marker:text-[#36D7B7] text-gray-300">
              {FEATURES.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>
        </main>

        <footer className="border-t border-white/10 py-6 text-gray-400 text-sm">
          Built by Henry Myos. Not affiliated with the PDGA or the Disc Golf Pro Tour. The
          teams, events and scores in the screenshots are made up.
        </footer>
      </div>
    </div>
  );
}
