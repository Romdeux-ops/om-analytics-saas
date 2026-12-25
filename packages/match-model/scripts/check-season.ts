/**
 * Contrôles de la simulation de fin de saison : départage officiel, tirage des scores, reproductibilité.
 * Usage : `bun run season:check`. Aucune base, aucun réseau, quelques secondes.
 */
import { scoreGrid } from "../src/grid";
import { loadHistory } from "../src/history-data";
import type { TeamParams } from "../src/params";
import { mulberry } from "../src/random";
import { Season, drawScore, remainingPairings, simulateSeason, type SeasonScore } from "../src/season";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

type Match = [home: number, away: number, hg: number, ag: number];
/** Rangs obtenus avec dix graines : un seul résultat possible si le départage n'a pas eu recours au tirage au sort. */
function rankings(size: number, matches: readonly Match[]): string[] {
  const season = new Season(size);
  for (const m of matches) season.play(...m);
  return [...new Set(Array.from({ length: 10 }, (_, seed) => season.ranking(mulberry(seed)).join()))].sort();
}
const expectRanking = (label: string, size: number, matches: readonly Match[], expected: string) => {
  const found = rankings(size, matches);
  check(label, found.join(" | ") === expected, found.join(" | "));
};

console.log("Départage (article 518 ter)");
expectRanking("points d'abord, malgré une moins bonne différence de buts", 3, [[0, 1, 1, 0], [0, 2, 1, 0], [1, 2, 9, 0]], "0,1,2");
expectRanking("1. différence de buts générale avant la confrontation directe", 4, [[0, 1, 1, 0], [1, 0, 0, 0], [1, 2, 5, 0], [3, 0, 1, 0], [1, 3, 0, 0], [0, 3, 0, 0]], "1,3,0,2");
// Clubs 0 et 1 : mêmes points, même différence ; 1 a marqué davantage, 0 a gagné la confrontation directe.
const direct: Match[] = [[0, 1, 1, 0], [1, 0, 0, 0], [2, 0, 1, 0], [1, 2, 4, 3], [3, 1, 2, 2], [0, 3, 0, 0]];
expectRanking("2. confrontation directe avant les buts marqués", 4, direct, "0,1,2,3");
expectRanking("   ignorée tant que les deux matchs ne sont pas joués", 4, [[0, 1, 1, 0], [2, 0, 1, 0], [1, 2, 4, 3], [3, 1, 0, 0], [0, 3, 0, 0]], "1,0,2,3");
expectRanking("3. différence de buts des confrontations directes", 3, [[0, 1, 3, 0], [1, 0, 1, 0], [1, 2, 5, 3], [0, 2, 1, 0], [2, 0, 3, 0]], "0,1,2");
expectRanking("4. buts marqués", 4, [[0, 1, 0, 0], [1, 0, 0, 0], [0, 2, 1, 0], [1, 3, 2, 1]], "1,0,3,2");
expectRanking("8. égalité parfaite : tirage au sort", 2, [[0, 1, 1, 1], [1, 0, 1, 1]], "0,1 | 1,0");

console.log("\nClassements finals réels (historique du dépôt)");
const FINAL: Record<string, string> = { "2324": "Paris-SG, Monaco, Brest, Lille, Nice", "2425": "Paris-SG, Marseille, Monaco, Nice, Lille" };
for (const [season, expected] of Object.entries(FINAL)) {
  const matches = loadHistory().filter((m) => m.season === season);
  const teams = [...new Set(matches.map((m) => m.home))].sort();
  const table = new Season(teams.length);
  for (const m of matches) table.play(teams.indexOf(m.home), teams.indexOf(m.away), m.hg, m.ag);
  const top = table.ranking(mulberry(1)).slice(0, 5).map((i) => teams[i]).join(", ");
  check(`cinq premiers ${season}`, top === expected, top);
}

console.log("\nTirage des scores");
{
  const DRAWS = 400_000;
  const [lambdaHome, lambdaAway, rho] = [1.6, 1.1, -0.1];
  const grid = scoreGrid(lambdaHome, lambdaAway, rho);
  const random = mulberry(7);
  const counts = new Map<string, number>();
  for (let i = 0; i < DRAWS; i++) {
    const key = drawScore(lambdaHome, lambdaAway, rho, random).join("-");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let worst = 0;
  for (let x = 0; x <= 4; x++) {
    for (let y = 0; y <= 4; y++) {
      const p = grid[x][y];
      worst = Math.max(worst, Math.abs((counts.get(`${x}-${y}`) ?? 0) / DRAWS - p) / Math.sqrt((p * (1 - p)) / DRAWS));
    }
  }
  check("fréquences conformes à la grille du modèle (25 scores)", worst < 4, `écart maximal ${worst.toFixed(1)} erreur-type`);
}

console.log("\nSimulation");
const strength = (att: number, def: number): TeamParams => ({ att, def, attSd: 0.1, defSd: 0.1, elo: 1500, priorAtt: 0, priorDef: 0, promoted: false, effectiveMatches: 20 });
const teams = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"];
const params = {
  league: { mu: 0.2, gamma: 0.2, homeFactor: 1.22, rho: -0.05, beta: 0.74, sigma: 0.15, halfLifeDays: 365, windowDays: 1500, elo: { k: 20, homeAdvantage: 60, promotedRating: 1500, mean: 1500 } },
  teams: Object.fromEntries(teams.map((team, i) => [team, strength(0.3 - 0.12 * i, -0.3 + 0.12 * i)])),
};
const pairings = remainingPairings(teams, []);
check("30 affiches pour six clubs", pairings.length === 30);
const score = (m: (typeof pairings)[number], i: number): SeasonScore => ({ ...m, homeGoals: i % 3, awayGoals: i % 2 });
const half = pairings.slice(0, 12).map(score);
const base = simulateSeason({ params, teams, played: half, draws: 5000 });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
check("deux calculs identiques donnent les mêmes chiffres", same(base, simulateSeason({ params, teams, played: half, draws: 5000 })));
check("l'ordre des clubs et des matchs reçus ne change rien", same(base, simulateSeason({ params, teams: [...teams].reverse(), played: [...half].reverse(), draws: 5000 })));
check("une autre graine donne d'autres tirages", !same(base, simulateSeason({ params, teams, played: half, draws: 5000, seed: 1 })));
check("chaque club a une place, chaque place un club", teams.every((team, i) =>
  Math.abs(base[team].reduce((a, b) => a + b, 0) - 1) < 1e-9 && Math.abs(teams.reduce((s, t) => s + base[t][i], 0) - 1) < 1e-9));
const blank = simulateSeason({ params, teams, played: [], draws: 5000 });
check("à calendrier vierge, le plus fort est premier le plus souvent", teams.every((team, i) => i === 0 || blank[teams[i - 1]][0] > blank[team][0]));
const done = simulateSeason({ params, teams, played: pairings.map(score), draws: 200 });
check("saison terminée : uniquement des certitudes", teams.every((team) => done[team].every((p) => p === 0 || p === 1)));
check("un retrait de 100 points condamne à la dernière place", simulateSeason({ params, teams, played: half, adjustments: { Alpha: -100 }, draws: 500 }).Alpha[5] === 1);
let refused = false;
try {
  simulateSeason({ params, teams: [...teams, "Inconnu"], played: [], draws: 1 });
} catch {
  refused = true;
}
check("club inconnu du modèle : refus, pas de chiffre inventé", refused);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
