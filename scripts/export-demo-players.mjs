// Exports the player pool for the no-login mock draft at /try: names, divisions and PDGA world
// ranks only, read with the public anon key (players is publicly readable).
// Run: node --env-file=.env.local scripts/export-demo-players.mjs
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const { data, error } = await supabase
  .from("players")
  .select("name, division, world_ranking, overall_rank")
  .in("division", ["MPO", "FPO"])
  .not("overall_rank", "is", null)
  .order("overall_rank");
if (error) throw new Error(error.message);

const players = data.map((p, i) => ({
  id: i + 1,
  name: p.name,
  division: p.division,
  worldRanking: p.world_ranking,
  overallRank: p.overall_rank,
}));
writeFileSync("lib/demo/players.json", `[\n${players.map((p) => `  ${JSON.stringify(p)}`).join(",\n")}\n]\n`);
console.log(`${players.length} players written`);
