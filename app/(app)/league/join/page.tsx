"use client";

import { Suspense, useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { joinLeague, type LeagueActionState } from "@/actions/leagues";

function JoinLeagueForm() {
  const [state, action, pending] = useActionState<LeagueActionState, FormData>(joinLeague, null);
  const searchParams = useSearchParams();
  const prefilledCode = (searchParams.get("code") ?? "").toUpperCase();

  return (
    <div className="max-w-md">
      <div className="mb-6">
        <Link href="/dashboard?home=1" className="text-gray-400 hover:text-gray-300 text-sm transition">
          ← Back to leagues
        </Link>
      </div>

      <h1 className="text-2xl font-bold text-white mb-6">Join a League</h1>

      <div className="bg-[#1a1d23] rounded-2xl p-6 border border-white/5">
        <form action={action} className="space-y-5">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Invite Code</label>
            <input aria-label="Invite Code"
              name="inviteCode"
              required
              defaultValue={prefilledCode}
              className="w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-[#4B3DFF] transition uppercase tracking-wider font-mono"
              placeholder="AB12CD34"
            />
            {prefilledCode && (
              <p className="text-gray-500 text-xs mt-1">Code filled in from your invite link.</p>
            )}
            {state?.errors?.inviteCode && (
              <p className="text-red-400 text-xs mt-1">{state.errors.inviteCode[0]}</p>
            )}
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">Your Team Name</label>
            <input aria-label="Your Team Name"
              name="teamName"
              required
              className="w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-[#4B3DFF] transition"
              placeholder="Ace Hunters"
            />
            {state?.errors?.teamName && (
              <p className="text-red-400 text-xs mt-1">{state.errors.teamName[0]}</p>
            )}
          </div>

          {state?.message && (
            <p className="text-red-400 text-sm bg-red-400/10 rounded-lg px-3 py-2">{state.message}</p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full bg-[#4B3DFF] hover:bg-[#3a2ee0] text-white font-semibold py-2.5 rounded-lg transition disabled:opacity-50"
          >
            {pending ? "Joining..." : "Join League"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function JoinLeaguePage() {
  return (
    <Suspense fallback={<div className="max-w-md text-gray-400 text-sm">Loading…</div>}>
      <JoinLeagueForm />
    </Suspense>
  );
}
