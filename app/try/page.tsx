import type { Metadata } from "next";
import Link from "next/link";
import { MockDraft } from "@/components/mock-draft";
import players from "@/lib/demo/players.json";

export const metadata: Metadata = {
  title: "Try a mock draft · Disc Fantasy",
  description: "Draft a fantasy disc golf team against seven bots. Get a draft grade, then play the season. No account needed.",
};

type DemoPlayer = (typeof players)[number] & { division: "MPO" | "FPO" };

export default function TryPage() {
  return (
    <main className="min-h-screen bg-[#0f1117] p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="text-gray-400 hover:text-white text-sm py-3 transition">
            ← Disc Fantasy
          </Link>
          <Link href="/signup?next=/league/new" className="text-[#36D7B7] hover:text-white text-sm py-3 transition">
            Create a league
          </Link>
        </div>
        <p className="text-gray-400 text-sm">
          Your lineup needs 4 MPO (open) and 2 FPO (women&apos;s) players, plus 2 on the bench.
          Players are ranked by their PDGA world rankings from December 2026. A reload
          starts over; only your best finish and grade are kept, on this device.
        </p>
        <MockDraft
          demo
          leagueId=""
          leagueName=""
          numTeams={8}
          rosterSize={8}
          mpoStarters={4}
          fpoStarters={2}
          currentUserId="demo"
          players={players as DemoPlayer[]}
        />
      </div>
    </main>
  );
}
