/**
 * Contrôles des zones de qualification et de relégation de Ligue 1.
 * Usage : `bun run standings:check-zones`. Aucune base, aucun réseau.
 */
import { ligue1Zone } from "../src/football-data";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const TOTAL = 18;
const ranksIn = (zone: ReturnType<typeof ligue1Zone>) =>
  Array.from({ length: TOTAL }, (_, i) => i + 1).filter((rank) => ligue1Zone(rank, TOTAL) === zone).join();

const EXPECTED = [
  ["champions-league", "1,2,3"],
  ["champions-league-qualifiers", "4"],
  ["europa-league", "5"],
  ["conference-league", "6"],
  [undefined, "7,8,9,10,11,12,13,14,15"],
  ["relegation-playoff", "16"],
  ["relegation", "17,18"],
] as const;

for (const [zone, ranks] of EXPECTED) check(zone ?? "sans zone", ranksIn(zone) === ranks, ranksIn(zone));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
