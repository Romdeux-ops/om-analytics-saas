/**
 * « La course à l'Europe » : la simulation de fin de saison vaut-elle mieux qu'une simple projection des points ?
 *
 * On repart de la J14 : dès que tous les clubs ont joué au moins 14 matchs, le modèle est ajusté sur les seuls
 * matchs déjà joués, par la fonction de production (`buildModelParams`), puis la fin de saison est simulée.
 * L'historique est coupé avant l'appel : rien de postérieur ne peut entrer dans le calcul.
 *
 * Usage : `bun run model:europe`. Écrit `docs/course-europe-resultats.md`.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  FROZEN_HYPER, ELO_BASE, SEASON_DRAWS, SEASON_SEED, Season, blockBootstrap, buildModelParams, hyperSignature, learnPaceError, mulberry, projectTopPlaces, seasonLabel, seasonTeams,
  simulateSeason, type HistoryMatch, type Hyper,
} from "@om/match-model/fit";
import { loadHistory } from "@om/match-model/history";
import { ci, ciPoints, createReport, f4, pct } from "../../match-model/scripts/evaluation";
import { ligue1Zone } from "../src/football-data";

const ROUNDS = 14;
/** Autres moments de la saison où la projection sera publiée. */
const STAGES = [3, 5, 10, 14, 20, 28, 32];
/** Saisons du test, postérieures au choix des réglages de production (2018-19 à 2022-23). */
const TEST = ["2324", "2425", "2526"];

/**
 * Complément : saisons antérieures, avec les réglages que l'évaluation pas à pas avait choisis sur les seules
 * saisons d'avant (`docs/simulation-favoris-resultats.md`, tableau 1).
 */
const settings = (k: number, promotedRating: number, halfLifeDays: number, sigma: number): Hyper => ({
  halfLifeDays, sigma, windowDays: 1500, elo: { ...ELO_BASE, k, promotedRating },
});
const EARLIER: Record<string, Hyper> = {
  "1718": settings(15, 1400, 365, 0.06),
  "1819": settings(15, 1400, Infinity, 0.1),
  "2021": settings(20, 1400, Infinity, 0.06),
  "2122": settings(15, 1450, 365, 0.15),
  "2223": settings(15, 1450, 365, 0.15),
};
const production = FROZEN_HYPER["2627"].hyper;

const history = loadHistory();
const teamsBySeason = seasonTeams(history);
const matchesOf = (season: string) => history.filter((m) => m.season === season);
const inTop = (rank: number, total: number) => ligue1Zone(rank, total) === "champions-league";

function table(teams: readonly string[], matches: readonly HistoryMatch[]) {
  const season = new Season(teams.length);
  for (const m of matches) season.play(teams.indexOf(m.home), teams.indexOf(m.away), m.hg, m.ag);
  const ranking = season.ranking(mulberry(SEASON_SEED));
  return { rows: season.rows, rankOf: teams.map((_, i) => ranking.indexOf(i) + 1), playedBy: teams.map((t) => matches.filter((m) => m.home === t || m.away === t).length) };
}

/** Situation après `rounds` journées et classement final d'une saison complète. */
function snapshot(season: string, rounds: number) {
  const teams = teamsBySeason[season];
  const matches = matchesOf(season);
  if (matches.length !== teams.length * (teams.length - 1)) throw new Error(`${season} : saison incomplète.`);
  const days = [...new Set(matches.map((m) => m.day))];
  const cutDay = days.find((day) => table(teams, matches.filter((m) => m.day <= day)).playedBy.every((n) => n >= rounds))!;
  const known = history.filter((m) => m.day <= cutDay);
  const played = matches.filter((m) => m.day <= cutDay);
  return { season, teams, known, played, now: table(teams, played), final: table(teams, matches), cutDate: played.at(-1)!.date };
}
type Snapshot = ReturnType<typeof snapshot>;

// ------------------------------------------------------------------ les prévisions comparées
function simulation(s: Snapshot, hyper: Hyper): number[] {
  const params = buildModelParams({ history: s.known, season: s.season, teams: s.teams, hyper, now: new Date(`${s.cutDate}T12:00:00Z`) });
  if (params.dataThrough > s.cutDate) throw new Error(`${s.season} : fuite, données jusqu'au ${params.dataThrough}.`);
  const ranks = simulateSeason({ params, teams: s.teams, played: s.played.map((m) => ({ home: m.home, away: m.away, homeGoals: m.hg, awayGoals: m.ag })) });
  return s.teams.map((t) => ranks[t].reduce((sum, p, i) => sum + (inTop(i + 1, s.teams.length) ? p : 0), 0));
}

/** Projection publiée ; `certain` retire la marge d'erreur et n'annonce plus que 0 ou 100 %. */
function projection(s: Snapshot, certain = false): number[] {
  const total = s.teams.length;
  const clubs = s.teams.map((club, i) => ({ club, rank: s.now.rankOf[i], points: s.now.rows[i].points, played: s.now.playedBy[i], goalDifference: s.now.rows[i].goalDifference }));
  const top = projectTopPlaces({
    clubs, places: s.teams.filter((_, i) => inTop(i + 1, total)).length,
    ...(certain ? { paceError: () => 0, draws: 1 } : { paceError: learnPaceError(history, s.season) }),
  });
  return s.teams.map((t) => top[t]);
}

const METHODS = ["Simulation (modèle)", "Projection au rythme, avec incertitude", "Projection au rythme, sans incertitude (0 ou 100 %)"] as const;
const outcomeOf = (s: Snapshot) => s.final.rankOf.map((rank) => (inTop(rank, s.teams.length) ? 1 : 0));
const lossesOf = (forecast: readonly number[], outcome: readonly number[]) => forecast.map((p, i) => (p - outcome[i]) ** 2);

function evaluate(season: string, hyper: Hyper) {
  const s = snapshot(season, ROUNDS);
  const forecasts = [simulation(s, hyper), projection(s), projection(s, true)];
  const outcome = outcomeOf(s);
  return { s, forecasts, outcome, losses: forecasts.map((f) => lossesOf(f, outcome)) };
}
type Evaluated = ReturnType<typeof evaluate>;

// ------------------------------------------------------------------ mesures
const average = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** Quantile à 97,5 % de la loi de Student, par degrés de liberté. */
const STUDENT: Record<number, number> = { 2: 4.3027, 7: 2.3646 };

/** Une saison = une observation : à l'intérieur, les places des clubs dépendent les unes des autres. */
function seasonInterval(values: readonly number[]) {
  const mean = average(values);
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1));
  const half = (STUDENT[values.length - 1] * sd) / Math.sqrt(values.length);
  return { mean, lo: mean - half, hi: mean + half };
}
const differences = (e: Evaluated, method: number) => e.losses[0].map((loss, i) => loss - e.losses[method][i]);

const { say, table: print, markdown } = createReport();
function compare(list: readonly Evaluated[]) {
  print(
    ["Prévision", "Brier", "Δ = simulation − cette prévision [IC 95 %, par saison]", "Même Δ [IC 95 %, par club]", "Saisons où la simulation fait mieux"],
    METHODS.map((name, m) => {
      const brier = f4(average(list.map((e) => average(e.losses[m]))));
      if (m === 0) return [name, brier, "référence", "référence", "—"];
      const bySeason = list.map((e) => average(differences(e, m)));
      const values = list.flatMap((e) => differences(e, m));
      const byClub = blockBootstrap(values, values.map((_, i) => String(i)));
      return [name, brier, ci(seasonInterval(bySeason)), ci(byClub), `${bySeason.filter((d) => d < 0).length} sur ${list.length}`];
    }),
  );
}

const test = TEST.map((season) => evaluate(season, production));
const earlier = Object.entries(EARLIER).map(([season, hyper]) => evaluate(season, hyper));
const all = [...earlier, ...test];

say("# La course à l'Europe : simulation contre projection des points");
say();
say(`Fichier généré par \`bun run model:europe\` le ${new Date().toISOString().slice(0, 10)}. Ne pas modifier à la main.`);
say();
say("- Question : à la J14, quelle est la probabilité que chaque club finisse dans les 3 premiers ?");
say(`- Test : ${TEST.map(seasonLabel).join(", ")}, soit 3 saisons de 18 clubs. Départ : ${test.map((e) => e.s.cutDate).join(", ")}, une fois tous les clubs à 14 matchs.`);
say(`- Simulation : ${SEASON_DRAWS} fins de saison, graine ${SEASON_SEED}, réglages de production (${hyperSignature(production)}), choisis sur 2018-19 à 2022-23.`);
say("- Projections : chaque club garde son rythme de points. L'incertitude est mesurée sur les saisons complètes antérieures à la saison testée, avec autant de matchs joués et restants (`projection.ts`).");
say("- Comparaison principale, fixée avant le calcul : la projection au rythme avec incertitude. Celle sans incertitude est plus facile à battre, car elle n'annonce que 0 ou 100 %.");
say("- Score de Brier : écart quadratique moyen entre la probabilité et le résultat, plus petit = meilleur. Δ négatif : la simulation fait mieux.");
say("- Intervalle par saison : loi de Student sur une valeur par saison. Intervalle par club : bootstrap, trop étroit car il traite les clubs d'une saison comme indépendants.");
say();
say("## 1. Les trois saisons du test");
say();
compare(test);
say("Par saison :");
say();
print(["Saison", ...METHODS], test.map((e) => [seasonLabel(e.s.season), ...e.losses.map((l) => f4(average(l)))]));
say("## 2. Prévisions à la J14 et résultat");
say();
say("Clubs à qui l'une des prévisions donnait au moins 5 %, ou qui ont fini dans les 3 premiers. Probabilités en %.");
say();
print(
  ["Saison", "Club", "Rang J14", ...METHODS.map((m) => m.replace("Projection", "Proj.")), "Rang final"],
  test.flatMap((e) =>
    [...e.s.teams.keys()]
      .filter((i) => e.outcome[i] || e.forecasts.some((f) => f[i] >= 0.05))
      .sort((a, b) => e.s.now.rankOf[a] - e.s.now.rankOf[b])
      .map((i) => [seasonLabel(e.s.season), e.s.teams[i], String(e.s.now.rankOf[i]), ...e.forecasts.map((f) => pct(f[i])), e.outcome[i] ? `**${e.s.final.rankOf[i]}**` : String(e.s.final.rankOf[i])]),
  ),
);
say("## 3. Complément : huit saisons");
say();
say(`Ajoute ${earlier.map((e) => seasonLabel(e.s.season)).join(", ")} (2019-20, arrêtée en mars, est exclue). Réglages de chaque saison choisis sur les seules saisons d'avant (\`simulation-favoris-resultats.md\`, tableau 1). En 2020-21, le modèle applique l'avantage du domicile habituel à une saison à huis clos, comme le ferait la production.`);
say();
compare(all);
print(["Saison", ...METHODS], all.map((e) => [seasonLabel(e.s.season), ...e.losses.map((l) => f4(average(l)))]));
say("## 4. Calibration, huit saisons");
say();
const BINS = [0, 0.05, 0.25, 0.5, 0.75, 1.0001];
for (const [m, name] of METHODS.slice(0, 2).entries()) {
  const cases = all.flatMap((e) => e.forecasts[m].map((p, i) => ({ p, hit: e.outcome[i], season: e.s.season })));
  say(`${name} :`);
  say();
  print(
    ["Probabilité annoncée", "Cas", "Annoncé (%)", "Observé (%)", "Observé − annoncé, en points [IC 95 %, par saison]"],
    BINS.slice(0, -1).map((lo, b) => {
      const cell = cases.filter((c) => c.p >= lo && c.p < BINS[b + 1]);
      return [
        `${pct(lo)} à ${pct(Math.min(1, BINS[b + 1]))} %`, String(cell.length), pct(average(cell.map((c) => c.p))), pct(average(cell.map((c) => c.hit))),
        ciPoints(blockBootstrap(cell.map((c) => c.hit - c.p), cell.map((c) => c.season))),
      ];
    }),
  );
}
say("## 5. La projection aux autres moments de la saison, huit saisons");
say();
say("Référence sans information : la même probabilité pour tous les clubs. Δ négatif : la projection fait mieux.");
say();
print(
  ["Matchs joués", "Brier de la projection", "Brier de la référence", "Δ [IC 95 %, par saison]", "Saisons où la projection fait mieux"],
  STAGES.map((rounds) => {
    const rows = all.map((e) => {
      const s = snapshot(e.s.season, rounds);
      const outcome = outcomeOf(s);
      return { projection: average(lossesOf(projection(s), outcome)), blind: average(lossesOf(outcome.map(() => average(outcome)), outcome)) };
    });
    const delta = rows.map((r) => r.projection - r.blind);
    return [String(rounds), f4(average(rows.map((r) => r.projection))), f4(average(rows.map((r) => r.blind))), ci(seasonInterval(delta)), `${delta.filter((d) => d < 0).length} sur ${rows.length}`];
  }),
);
say("## 6. Ce que ces résultats permettent de conclure");
say();
const reference = (list: readonly Evaluated[]) => seasonInterval(list.map((e) => average(differences(e, 1))));
const verdict = (d: { lo: number; hi: number }) => (d.hi < 0 ? "**la simulation fait mieux**" : d.lo > 0 ? "**la simulation fait moins bien**" : "**aucune des deux n'est démontrée meilleure**, l'intervalle contient zéro");
say(`- Trois saisons du test : Δ ${ci(reference(test))} ; ${verdict(reference(test))}.`);
say(`- Huit saisons : Δ ${ci(reference(all))} ; ${verdict(reference(all))}.`);
say("- Trois saisons ne donnent que neuf places à attribuer, dont celles du PSG, que toutes les prévisions voyaient venir. Seul un écart énorme entre deux méthodes pourrait y être démontré.");
say("- Les écarts entre saisons sont bien plus grands que les écarts entre méthodes : une saison surprenante coûte cher à toutes les prévisions.");

writeFileSync(join(import.meta.dir, "..", "..", "..", "docs", "course-europe-resultats.md"), markdown());
