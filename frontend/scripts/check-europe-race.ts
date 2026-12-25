/** Contrôles des textes de « La course à l'Europe ». Usage : `bun run scripts/check-europe-race.ts`. */
import { describeEuropeRace, formatChance } from "@/src/lib/ui/europe-race";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const at = (matchday: number, om: number, others: Record<string, number> = {}) => ({ matchday, places: 3, probabilities: { Marseille: om, ...others } });
const trend = (now: number, before: number | null) => describeEuropeRace(at(15, now), before === null ? null : at(14, before))!.trend;

const chances = [0, 0.0004, 0.0099, 0.01, 0.664, 0.99, 0.9996, 1].map(formatChance).join(" | ");
check("0 % et 100 % réservés aux certitudes", chances === "0 % | < 1 % | < 1 % | 1 % | 66 % | 99 % | > 99 % | 100 %", chances);
check("première valeur : aucune évolution inventée", trend(0.66, null).startsWith("Première valeur publiée"));
check("hausse", trend(0.664, 0.62) === "En hausse : 62 % à la J14", trend(0.664, 0.62));
check("baisse", trend(0.58, 0.62) === "En baisse : 62 % à la J14", trend(0.58, 0.62));
check("écart invisible une fois arrondi : stable", trend(0.6623, 0.6601) === "Stable depuis la J14", trend(0.6623, 0.6601));

const race = describeEuropeRace(at(15, 0.002, { "Paris-SG": 0.99, Lens: 0.4, Lille: 0.4, Metz: 0.0099 }), null)!;
const listed = race.contenders.map((c) => c.clubName).join();
check("rivaux triés, clubs sous 1 % écartés, OM toujours présent", listed === "Paris-SG,Lens,Lille,Marseille", listed);
check("sans l'OM, pas de bloc", describeEuropeRace({ matchday: 15, places: 3, probabilities: { Lens: 0.4 } }, null) === null);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
