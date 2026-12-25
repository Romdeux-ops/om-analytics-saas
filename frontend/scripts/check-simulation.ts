/**
 * Contrôles de cohérence du cœur de simulation (pas de framework de test dans le projet).
 * Usage : `bun scripts/check-simulation.ts` depuis `frontend/`.
 */
import { EXPLANATION_FACTORS, explainPrediction, gridMeans, gridOutcome } from "@om/match-model";
import { REFERENCE_PARAMS } from "@om/match-model/reference-params";
import { DEFAULT_ENGINE, ENGINES, runSimulation, buildSimTeam, syncedTime } from "@/src/lib/simulation";
import { liveContextOf, liveStateFromEvents, winProbabilityAt } from "@/src/lib/simulation/engines/dixon-coles";
import { explainWin, explanationSentence } from "@/src/lib/simulation/explanation";
import { liveOutcome } from "@/src/lib/simulation/live";
import { buildModelInput, buildSimulationModelData } from "@/src/lib/simulation/model-input";
import { applyLiveResults } from "@/src/lib/simulation/standings";
import { buildMultiplexFixtures } from "@/src/lib/simulation/matchday";
import { Rng } from "@/src/lib/simulation/rng";
import { chooseSubstitution, MIN_ON_PITCH, SCORE_MATTERS_FROM } from "@/src/lib/simulation/substitutions";
import { isSwinging, lastTurningPoint, stateAt, sweptZones, swingsAt } from "@/src/lib/simulation/timeline";
import type { SimPlayer, SimulatedMatch } from "@/src/lib/simulation";
import type { StandingRow } from "@/src/lib/types/standing";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const squad = (prefix: string): SimPlayer[] =>
  (["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD", "DEF", "MID", "MID", "FWD", "FWD"] as const).map(
    (position, i) => ({
      id: `${prefix}${i}`,
      name: `${prefix} Joueur ${i}`,
      shortName: `${prefix}${i}`,
      jersey: i + 1,
      position,
    }),
  );

const standings: StandingRow[] = Array.from({ length: 18 }, (_, i) => ({
  rank: i + 1,
  clubName: i === 16 ? "Marseille" : `Club ${i + 1}`,
  played: 5,
  won: 2,
  drawn: 1,
  lost: 2,
  goalsFor: 10 - Math.floor(i / 3),
  goalsAgainst: 4 + Math.floor(i / 3),
  points: 30 - i,
  isOm: i === 16,
  zone: i < 2 ? "champions-league" : i >= 15 ? "relegation" : undefined,
}));

const homeTeam = { ...buildSimTeam("Marseille", standings[16]) };
homeTeam.starters = squad("OM").slice(0, 11);
homeTeam.bench = squad("OM").slice(11);
const awayTeam = { ...buildSimTeam("Club 13", standings[12]) };
awayTeam.starters = squad("TFC").slice(0, 11);
awayTeam.bench = squad("TFC").slice(11);
const input = { home: homeTeam, away: awayTeam };

// 1. Déterminisme
const a = runSimulation(input, 123456);
const b = runSimulation(input, 123456);
const c = runSimulation(input, 654321);
check("même graine → mêmes événements", JSON.stringify(a.events) === JSON.stringify(b.events));
check("graine différente → match différent", JSON.stringify(a.events) !== JSON.stringify(c.events));

// 2. Ordres de grandeur sur 2 000 matchs
let goals = 0;
let shots = 0;
let cards = 0;
let subs = 0;
let probErr = 0;
let ratingOut = 0;
let eventsSorted = true;
for (let seed = 1; seed <= 2000; seed++) {
  const m = runSimulation(input, seed);
  const end = stateAt(m, m.duration);
  goals += end.score.home + end.score.away;
  shots += end.stats.home.shots + end.stats.away.shots;
  cards += end.stats.home.yellow + end.stats.away.yellow;
  subs += m.events.filter((e) => e.type === "substitution").length;
  for (const f of m.frames) {
    const sum = f.winProbability.home + f.winProbability.draw + f.winProbability.away;
    probErr = Math.max(probErr, Math.abs(sum - 1));
  }
  ratingOut += end.players.filter((p) => p.rating < 3 || p.rating > 10).length;
  for (let i = 1; i < m.events.length; i++) if (m.events[i].t < m.events[i - 1].t) eventsSorted = false;
  const last = m.frames[m.frames.length - 1].winProbability;
  const outcome = end.score.home > end.score.away ? last.home : end.score.home < end.score.away ? last.away : last.draw;
  if (outcome < 0.999) probErr = Math.max(probErr, 1 - outcome);
}
check("buts / match entre 2 et 3,5", goals / 2000 > 2 && goals / 2000 < 3.5, (goals / 2000).toFixed(2));
check("tirs / match entre 18 et 32", shots / 2000 > 18 && shots / 2000 < 32, (shots / 2000).toFixed(1));
check("jaunes / match entre 2 et 6", cards / 2000 > 2 && cards / 2000 < 6, (cards / 2000).toFixed(1));
check("remplacements / match entre 6 et 10", subs / 2000 >= 6 && subs / 2000 <= 10, (subs / 2000).toFixed(1));
check("probas 1/N/2 = 100 % et certitude au coup de sifflet final", probErr < 1e-6, probErr.toExponential(2));
check("notes bornées entre 3 et 10", ratingOut === 0);
check("événements triés dans le temps", eventsSorted);

// 3. Classement en direct
const fixtures = buildMultiplexFixtures(standings, ["Marseille", "Club 13"], 42);
check("8 autres affiches, chaque club une fois", fixtures.length === 8 && new Set(fixtures.flatMap((f) => [f.input.home.name, f.input.away.name])).size === 16);
const results = [
  { home: "Marseille", away: "Club 13", homeGoals: 2, awayGoals: 1 },
  ...fixtures.map((f, i) => ({ home: f.input.home.name, away: f.input.away.name, homeGoals: i % 3, awayGoals: 1 })),
];
const live = applyLiveResults(standings, results);
const basePoints = standings.reduce((s, r) => s + r.points, 0);
const livePoints = live.reduce((s, r) => s + r.points, 0);
const expected = results.reduce((s, r) => s + (r.homeGoals === r.awayGoals ? 2 : 3), 0);
check("points distribués cohérents", livePoints - basePoints === expected, `${livePoints - basePoints} vs ${expected}`);
check("rangs uniques 1..18", live.map((r) => r.rank).join() === Array.from({ length: 18 }, (_, i) => i + 1).join());
check("zones attachées aux places", live[0].zone === "champions-league" && live[17].zone === "relegation");

// 4. Synchronisation du multiplex
const other = runSimulation(fixtures[0].input, 7);
check("multiplex à la pause quand le match principal y est", syncedTime(a, other, a.halfTimeAt) === Math.min(a.halfTimeAt, other.halfTimeAt));
check("multiplex terminé au coup de sifflet final", syncedTime(a, other, a.duration) === other.duration);

// ====================================================================================
// Contrôles du moteur de référence (Dixon-Coles, « score d'abord »)
// ====================================================================================
console.log("\n— Moteur de référence —");
check("le moteur par défaut est Dixon-Coles, le générateur de démonstration reste disponible", DEFAULT_ENGINE.id === "dixon-coles" && ENGINES.some((e) => e.id === "placeholder"));

// Affiche réelle de la copie de référence des paramètres (match de l'OM de la journée prédite).
const params = REFERENCE_PARAMS;
const omFixture = params.fixtures.find((f) => f.home === "Marseille" || f.away === "Marseille") ?? params.fixtures[0];
const model = buildModelInput(params, omFixture.home, omFixture.away)!;
const calibratedInput = { home: { ...homeTeam, name: omFixture.home }, away: { ...awayTeam, name: omFixture.away }, model };
const predicted = gridOutcome(model.grid);
console.log(
  `  Affiche testée : ${omFixture.home} – ${omFixture.away}, prédiction ${(100 * predicted.home).toFixed(1)} / ${(100 * predicted.draw).toFixed(1)} / ${(100 * predicted.away).toFixed(1)} %, ` +
    `buts attendus ${model.lambdaHome.toFixed(2)} – ${model.lambdaAway.toFixed(2)}`,
);

// 5. Convergence : fréquence des scores simulés → grille prédite.
const RUNS = 6000;
function convergence(label: string, simInput: typeof calibratedInput | typeof input, grid: readonly (readonly number[])[]) {
  const counts = grid.map((row) => row.map(() => 0));
  const outcomes = { home: 0, draw: 0, away: 0 };
  const startedAt = performance.now();
  for (let seed = 1; seed <= RUNS; seed++) {
    const m = runSimulation(simInput, seed);
    const s = stateAt(m, m.duration).score;
    counts[Math.min(s.home, grid.length - 1)][Math.min(s.away, grid.length - 1)] += 1;
    outcomes[s.home > s.away ? "home" : s.home < s.away ? "away" : "draw"] += 1;
  }
  const ms = (performance.now() - startedAt) / RUNS;
  let totalVariation = 0;
  let worst = 0;
  for (let x = 0; x < grid.length; x++) {
    for (let y = 0; y < grid[x].length; y++) {
      const p = grid[x][y];
      const f = counts[x][y] / RUNS;
      totalVariation += Math.abs(f - p) / 2;
      // Écart rapporté à l'écart-type d'échantillonnage, pour les cases suffisamment fréquentes.
      if (p * RUNS >= 5) worst = Math.max(worst, Math.abs(f - p) / Math.sqrt((p * (1 - p)) / RUNS));
    }
  }
  const p = gridOutcome(grid);
  const sd = (q: number) => Math.sqrt((q * (1 - q)) / RUNS);
  const z = Math.max(Math.abs(outcomes.home / RUNS - p.home) / sd(p.home), Math.abs(outcomes.draw / RUNS - p.draw) / sd(p.draw), Math.abs(outcomes.away / RUNS - p.away) / sd(p.away));
  check(
    `${label} : 1/N/2 simulé ≈ prédit (${RUNS} graines, écart < 3,5 σ)`,
    z < 3.5,
    `simulé ${(100 * outcomes.home / RUNS).toFixed(1)} / ${(100 * outcomes.draw / RUNS).toFixed(1)} / ${(100 * outcomes.away / RUNS).toFixed(1)} % ; prédit ${(100 * p.home).toFixed(1)} / ${(100 * p.draw).toFixed(1)} / ${(100 * p.away).toFixed(1)} % ; écart max ${z.toFixed(2)} σ`,
  );
  check(`${label} : chaque score exact ≈ grille (écart < 4 σ par case)`, worst < 4, `pire case ${worst.toFixed(2)} σ ; distance en variation totale ${totalVariation.toFixed(4)}`);
  return ms;
}
const msPerMatch = convergence("convergence (modèle calibré)", calibratedInput, model.grid);
convergence("convergence (repli sans modèle)", input, liveContextOf(runSimulation(input, 1)).grid);
check("un match simulé en moins de 20 ms (navigateur : 1 + 8 matchs)", msPerMatch < 20, `${msPerMatch.toFixed(2)} ms par match`);

// 6. Cohérence des probabilités en direct.
{
  const m = runSimulation(calibratedInput, 2024);
  const p0 = m.frames[0].winProbability;
  const err = Math.max(Math.abs(p0.home - predicted.home), Math.abs(p0.draw - predicted.draw), Math.abs(p0.away - predicted.away));
  check("probabilités à t = 0 identiques à la prédiction d'avant-match", err < 1e-9, err.toExponential(2));
  const means = gridMeans(model.grid);
  check("buts attendus transmis = moyennes de la grille", Math.abs(means.home - model.lambdaHome) < 5e-3 && Math.abs(means.away - model.lambdaAway) < 5e-3);

  let framesFromHistory = true;
  for (let k = 0; k <= m.duration; k++) {
    const p = winProbabilityAt(m, m.events, k);
    const f = m.frames[k].winProbability;
    if (Math.abs(p.home - f.home) + Math.abs(p.draw - f.draw) + Math.abs(p.away - f.away) > 1e-12) framesFromHistory = false;
  }
  check("chaque frame se recalcule depuis les seuls événements passés", framesFromHistory);
}

// 7. Invariance : même histoire jusqu'à t, carton rouge futur différent → même probabilité.
{
  let redMatch = runSimulation(calibratedInput, 1);
  for (let seed = 1; seed < 500; seed++) {
    const m = runSimulation(calibratedInput, seed);
    const red = m.events.find((e) => e.type === "red");
    if (red && red.t > 30 && red.t < m.duration - 15) {
      redMatch = m;
      break;
    }
  }
  const red = redMatch.events.find((e) => e.type === "red")!;
  // Trois futurs alternatifs : sans rouge, rouge plus tard, rouge pour l'autre équipe.
  const withoutRed = redMatch.events.filter((e) => e.type !== "red");
  const later = redMatch.events.map((e) => (e.type === "red" ? { ...e, t: Math.min(redMatch.duration - 1, e.t + 10) } : e)).sort((a, b) => a.t - b.t);
  const swapped = redMatch.events.map((e) => (e.type === "red" ? { ...e, team: e.team === "home" ? ("away" as const) : ("home" as const) } : e));
  let maxBefore = 0;
  let maxAfter = 0;
  for (let k = 0; k <= redMatch.duration; k++) {
    const base = winProbabilityAt(redMatch, redMatch.events, k);
    for (const alt of [withoutRed, later, swapped]) {
      const p = winProbabilityAt(redMatch, alt, k);
      const d = Math.abs(p.home - base.home) + Math.abs(p.draw - base.draw) + Math.abs(p.away - base.away);
      if (k < red.t) maxBefore = Math.max(maxBefore, d);
      else if (k < redMatch.duration) maxAfter = Math.max(maxAfter, d);
    }
  }
  check(`invariance : avant le rouge (${red.minute}'), la probabilité ne dépend pas du rouge à venir`, maxBefore < 1e-12, `écart max ${maxBefore.toExponential(2)}`);
  check("le rouge, une fois sorti, déplace bien la probabilité", maxAfter > 1e-3, `écart max ${maxAfter.toFixed(4)}`);

  // Même test directement sur la forme close : l'état à t ne contient aucune information future.
  const ctx = liveContextOf(redMatch);
  const state = liveStateFromEvents(redMatch.events, Math.floor(red.t) - 1);
  const a = liveOutcome(ctx, state);
  const b = liveOutcome(ctx, liveStateFromEvents(withoutRed, Math.floor(red.t) - 1));
  check("forme close : états identiques → probabilités identiques", a.home === b.home && a.draw === b.draw && a.away === b.away && state.red.home === null && state.red.away === null);
}

// 8. Calibration des probabilités en direct contre le générateur lui-même (à la 30e et à la 70e minute).
{
  for (const minute of [30, 70]) {
    const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, o: 0 }));
    for (let seed = 1; seed <= RUNS; seed++) {
      const m = runSimulation(calibratedInput, seed);
      const t = minute <= 45 ? minute : m.halfTimeAt + (minute - 45);
      const final = stateAt(m, m.duration).score;
      const p = m.frames[t].winProbability;
      for (const [prob, won] of [[p.home, final.home > final.away], [p.draw, final.home === final.away], [p.away, final.home < final.away]] as const) {
        const bin = bins[Math.min(9, Math.floor(prob * 10))];
        bin.n += 1;
        bin.p += prob;
        bin.o += won ? 1 : 0;
      }
    }
    // Écart moyen pondéré entre probabilité annoncée et fréquence réalisée.
    const total = bins.reduce((s, b) => s + b.n, 0);
    const gap = bins.reduce((s, b) => s + (b.n ? Math.abs(b.p - b.o) : 0), 0) / total;
    check(`probabilités en direct calibrées à la ${minute}e minute`, gap < 0.012, `écart moyen ${(100 * gap).toFixed(2)} point(s) sur ${RUNS} matchs`);
  }
}

// 9. Fréquences d'événements : simulé contre mesuré sur l'historique.
{
  const rates = model.eventRates;
  const sum = { goals1: 0, goals: 0, shots: 0, onTarget: 0, corners: 0, fouls: 0, yellow: 0, red: 0 };
  let expectedShots = 0;
  let expectedCorners = 0;
  const lh = Math.log(model.lambdaHome);
  const la = Math.log(model.lambdaAway);
  expectedShots =
    Math.exp(rates.nonGoalShots.homeIntercept + rates.nonGoalShots.ownSlope * lh + rates.nonGoalShots.opponentSlope * la) +
    Math.exp(rates.nonGoalShots.awayIntercept + rates.nonGoalShots.ownSlope * la + rates.nonGoalShots.opponentSlope * lh) +
    model.lambdaHome + model.lambdaAway;
  expectedCorners =
    Math.exp(rates.corners.homeIntercept + rates.corners.ownSlope * lh + rates.corners.opponentSlope * la) +
    Math.exp(rates.corners.awayIntercept + rates.corners.ownSlope * la + rates.corners.opponentSlope * lh);
  const n = 3000;
  for (let seed = 1; seed <= n; seed++) {
    const m = runSimulation(calibratedInput, seed);
    const end = stateAt(m, m.duration);
    const half = stateAt(m, m.halfTimeAt);
    sum.goals += end.score.home + end.score.away;
    sum.goals1 += half.score.home + half.score.away;
    for (const side of ["home", "away"] as const) {
      sum.shots += end.stats[side].shots;
      sum.onTarget += end.stats[side].shotsOnTarget;
      sum.corners += end.stats[side].corners;
      sum.fouls += end.stats[side].fouls;
      sum.yellow += end.stats[side].yellow;
      sum.red += end.stats[side].red;
    }
  }
  const near = (value: number, target: number, tolerance: number) => Math.abs(value - target) <= tolerance * target;
  const report = (value: number, target: number) => `simulé ${value.toFixed(2)}, cible ${target.toFixed(2)}`;
  const fouls = rates.fouls.home + rates.fouls.away;
  const yellows = rates.fouls.home * rates.yellowPerFoul.home + rates.fouls.away * rates.yellowPerFoul.away;
  const reds = rates.redProbability.home + rates.redProbability.away;
  check("tirs par match conformes au modèle de comptage mesuré (± 5 %)", near(sum.shots / n, expectedShots, 0.05), report(sum.shots / n, expectedShots));
  check("corners par match conformes (± 5 %)", near(sum.corners / n, expectedCorners, 0.05), report(sum.corners / n, expectedCorners));
  check("fautes par match conformes à la mesure (± 5 %)", near(sum.fouls / n, fouls + reds, 0.05), report(sum.fouls / n, fouls + reds));
  check("jaunes par match conformes à la mesure (± 8 %)", near(sum.yellow / n, yellows, 0.08), report(sum.yellow / n, yellows));
  check("rouges par match conformes à la mesure (± 15 %)", near(sum.red / n, reds, 0.15), report(sum.red / n, reds));
  // Le partage par période est décalé par les rares cartons rouges et le but refusé : tolérance large.
  check("part des buts en première période conforme à la mesure (± 2 points)", Math.abs(sum.goals1 / sum.goals - rates.firstHalfGoalShare) < 0.02, `simulé ${(100 * sum.goals1 / sum.goals).toFixed(1)} %, mesuré ${(100 * rates.firstHalfGoalShare).toFixed(1)} %`);
}

// 10. Multiplex réel, repli illustratif et matchs hors Ligue 1.
{
  const data = buildSimulationModelData(params, omFixture.home, omFixture.away);
  const names = Object.keys(params.teams);
  const table: StandingRow[] = names.map((clubName, i) => ({ ...standings[i], clubName, isOm: clubName === "Marseille" }));
  const real = buildMultiplexFixtures(table, [omFixture.home, omFixture.away], 42, data.multiplex);
  check(
    "multiplex : affiches du calendrier réel, toutes prédites par le modèle",
    real.length === params.fixtures.length - 1 && real.every((f) => f.source === "calendrier" && !!f.input.model),
    `${real.length} affiches`,
  );
  const fallback = buildMultiplexFixtures(table, [omFixture.home, omFixture.away], 42, null);
  check("multiplex de repli étiqueté illustratif, sans modèle", fallback.length === 8 && fallback.every((f) => f.source === "illustratif" && !f.input.model));
  check("match hors Ligue 1 : aucune prédiction transmise", buildModelInput(params, "Marseille", "Olympiacos") === undefined && buildSimulationModelData(params, "Marseille", "Olympiacos").main === undefined);
  // Un match de la journée déjà joué : score réel transmis tel quel, jamais simulé ni ajouté au classement live.
  const alreadyPlayed = params.fixtures.find((f) => f !== omFixture)!;
  const withPlayed = {
    ...params,
    fixtures: params.fixtures.filter((f) => f !== alreadyPlayed),
    playedFixtures: [{ matchday: alreadyPlayed.matchday, date: alreadyPlayed.date, home: alreadyPlayed.home, away: alreadyPlayed.away, homeScore: 3, awayScore: 1 }],
  };
  const playedData = buildSimulationModelData(withPlayed, omFixture.home, omFixture.away);
  const simulated = buildMultiplexFixtures(table, [omFixture.home, omFixture.away], 42, playedData.multiplex);
  check(
    "match de la journée déjà joué : score réel conservé, exclu des matchs simulés",
    playedData.played?.length === 1 &&
      playedData.played[0].homeGoals === 3 &&
      playedData.played[0].awayGoals === 1 &&
      simulated.length === params.fixtures.length - 2 &&
      simulated.every((f) => f.input.home.name !== alreadyPlayed.home && f.input.away.name !== alreadyPlayed.away),
    `${alreadyPlayed.home} 3-1 ${alreadyPlayed.away} (score fictif du test), ${simulated.length} matchs simulés`,
  );
  const onlyPlayed = buildSimulationModelData({ ...params, fixtures: [omFixture], playedFixtures: withPlayed.playedFixtures }, omFixture.home, omFixture.away);
  check(
    "toutes les autres affiches déjà jouées : aucun appariement fictif de repli",
    buildMultiplexFixtures(table, [omFixture.home, omFixture.away], 42, onlyPlayed.multiplex).length === 0 && onlyPlayed.multiplex !== null,
  );
  const direct = buildModelInput(params, omFixture.away, omFixture.home);
  check("affiche de Ligue 1 hors journée : prédiction en forme close depuis les forces", direct?.provenance.source === "forces");
}

// 11. Calibration sur les résultats connus : garde-fous lus dans le dernier backtest.
{
  const bt = params.backtest;
  const find = (prefix: string) => Object.entries(bt?.rps ?? {}).find(([k]) => k.startsWith(prefix))?.[1] ?? NaN;
  const model = find("E.");
  check(
    "backtest : le modèle fait mieux que les fréquences de base et que l'ancien modèle",
    !!bt && model < find("(1)") && model < find("(3)"),
    bt ? `RPS modèle ${model}, fréquences de base ${find("(1)")}, ancien modèle ${find("(3)")}, cotes ${find("(4)")} (${bt.matches} matchs)` : "backtest absent des paramètres",
  );
}

// 12. Remplacements. Règles choisies, faute de données : on contrôle qu'elles sont suivies, pas qu'elles sont réalistes.
{
  const LINES = ["DEF", "MID", "FWD"] as const;
  const rank = (p: SimPlayer) => LINES.indexOf(p.position as (typeof LINES)[number]);
  const byId = new Map([...squad("OM"), ...squad("TFC")].map((p) => [p.id, p]));
  const subsOf = (m: SimulatedMatch) => m.events.filter((e) => e.type === "substitution");

  let leftAfterEntering = 0;
  const minutes = new Map<string, number>();
  const out = new Map<string, number>();
  let total = 0;
  for (const engine of ENGINES) {
    for (let seed = 1; seed <= 1000; seed++) {
      const entered = new Set<string>();
      for (const e of subsOf(runSimulation(input, seed, engine))) {
        if (entered.has(e.secondaryPlayerId!)) leftAfterEntering += 1;
        entered.add(e.playerId!);
        if (engine !== DEFAULT_ENGINE) continue;
        total += 1;
        const slot = e.minute < 65 ? "56-64" : e.minute < 75 ? "65-74" : "75-84";
        minutes.set(slot, (minutes.get(slot) ?? 0) + 1);
        const { position } = byId.get(e.secondaryPlayerId!)!;
        out.set(position, (out.get(position) ?? 0) + 1);
      }
    }
  }
  check("remplacements : un joueur entré en jeu ne ressort jamais (deux moteurs, 1 000 graines chacun)", leftAfterEntering === 0);
  const shares = (counts: Map<string, number>) => [...counts].sort().map(([k, n]) => `${k} ${Math.round((100 * n) / total)} %`).join(", ");
  console.log(`  Répartition simulée (choisie, non comparée à des matchs réels) : minutes ${shares(minutes)} ; sortants ${shares(out)}`);

  // Règles de score, sur la fonction seule : de combien de lignes l'équipe avance-t-elle à chaque changement ?
  const team = squad("OM");
  const shifts = (minute: number, lead: number) => {
    const counts = { back: 0, same: 0, forward: 0 };
    const rng = new Rng(minute * 100 + lead);
    for (let i = 0; i < 4000; i++) {
      const change = chooseSubstitution(rng, { onPitch: team.slice(0, 11), bench: team.slice(11), enteredIds: new Set(), minute, lead })!;
      const shift = rank(change.incoming) - rank(change.out);
      counts[shift > 0 ? "forward" : shift < 0 ? "back" : "same"] += 1;
    }
    return counts;
  };
  const early = [shifts(SCORE_MATTERS_FROM - 1, -2), shifts(SCORE_MATTERS_FROM - 1, 2), shifts(85, 0)];
  check(`remplacements : poste pour poste avant la ${SCORE_MATTERS_FROM}e ou à égalité`, early.every((c) => c.back === 0 && c.forward === 0));
  const trailing = shifts(SCORE_MATTERS_FROM, -1);
  const leading = shifts(SCORE_MATTERS_FROM, 1);
  check("remplacements : menée en fin de match, l'équipe n'avance que vers l'avant", trailing.forward > 400 && trailing.back === 0, JSON.stringify(trailing));
  check("remplacements : devant en fin de match, elle ne recule que vers l'arrière", leading.back > 400 && leading.forward === 0, JSON.stringify(leading));

  // Version gratuite : sans composition saisie, les actions vont aux clubs, sans joueur inventé ni changement.
  const anonymous = { ...calibratedInput, home: buildSimTeam(omFixture.home), away: buildSimTeam(omFixture.away) };
  const clubs = [omFixture.home, omFixture.away];
  let named = 0;
  let gridGap = 0;
  let unsigned = 0;
  let goalsSeen = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const m = runSimulation(anonymous, seed);
    const end = stateAt(m, m.duration);
    named += m.events.filter((e) => e.playerId || e.secondaryPlayerId || e.type === "substitution").length + end.players.length;
    unsigned += end.goals.filter((g) => !clubs.includes(g.playerName)).length + m.events.filter((e) => /undefined|\{/.test(e.text)).length;
    goalsSeen += end.goals.length;
    gridGap = Math.max(gridGap, Math.abs(m.frames[0].winProbability.home - predicted.home));
  }
  check(`sans composition : aucun joueur nommé, les buts signés du club (${goalsSeen} buts)`, named === 0 && unsigned === 0 && goalsSeen > 0);
  check("sans composition : même probabilité d'avant-match", gridGap < 1e-9);

  // Cas limites : ligne au minimum, banc sans joueur de champ, plus aucun titulaire à sortir.
  const threeBack = team.slice(0, 11).filter((p) => p.id !== "OM1");
  let brokenLine = 0;
  for (let i = 0; i < 2000; i++) {
    const change = chooseSubstitution(new Rng(i), { onPitch: threeBack, bench: team.slice(11), enteredIds: new Set(), minute: 85, lead: -1 });
    if (change?.out.position === "DEF" && change.incoming.position !== "DEF") brokenLine += 1;
  }
  check(`remplacements : jamais moins de ${MIN_ON_PITCH.DEF} défenseurs par choix tactique`, brokenLine === 0);
  const context = { onPitch: team.slice(0, 11), enteredIds: new Set<string>(), minute: 80, lead: 0 };
  check(
    "remplacements : pas de changement sans joueur de champ sur le banc, ni si tous les présents sont déjà entrés",
    chooseSubstitution(new Rng(1), { ...context, bench: [team[0]] }) === null &&
      chooseSubstitution(new Rng(1), { ...context, bench: team.slice(11), enteredIds: new Set(team.map((p) => p.id)) }) === null,
  );

  // Les remplacements ont leur propre tirage : avec ou sans banc, même score, mêmes minutes, mêmes probabilités.
  const noBench = { ...calibratedInput, home: { ...calibratedInput.home, bench: [] }, away: { ...calibratedInput.away, bench: [] } };
  const skeleton = (m: SimulatedMatch) =>
    JSON.stringify([m.events.filter((e) => e.type !== "substitution").map((e) => [e.t, e.type, e.team, e.xg]), m.frames]);
  let moved = 0;
  for (let seed = 1; seed <= 300; seed++) if (skeleton(runSimulation(calibratedInput, seed)) !== skeleton(runSimulation(noBench, seed))) moved += 1;
  check("remplacements sans effet sur les buts, les cartons ni les probabilités, à graine égale (300 graines)", moved === 0);
}

// 13. « Pourquoi 45 % ? » : les parts s'additionnent jusqu'à la prédiction, sur toutes les affiches possibles.
{
  const clubs = Object.keys(params.teams);
  let sumError = 0;
  let massError = 0;
  let displayError = 0;
  let homeAdvantageWrong = 0;
  let pairs = 0;
  for (const home of clubs) {
    for (const away of clubs) {
      if (home === away) continue;
      pairs += 1;
      const explanation = explainPrediction(params, home, away)!;
      const target = gridOutcome(buildModelInput(params, home, away)!.grid);
      const parts = EXPLANATION_FACTORS.map((f) => explanation.contributions[f]);
      for (const o of ["home", "draw", "away"] as const) {
        sumError = Math.max(sumError, Math.abs(explanation.baseline[o] + parts.reduce((s, p) => s + p[o], 0) - target[o]));
      }
      // Ce qu'un facteur donne à une issue, il le prend aux deux autres.
      for (const p of parts) massError = Math.max(massError, Math.abs(p.home + p.draw + p.away));
      if (explanation.contributions.home.home <= 0 || explanation.contributions.home.away >= 0) homeAdvantageWrong += 1;
      for (const side of ["home", "away"] as const) {
        const win = explainWin(explanation, side, target[side]);
        const exact = [explanation.baseline[side], ...parts.map((p) => p[side])];
        const shown = [win.start, ...win.parts.map((p) => p.points)];
        if (win.start + win.parts.reduce((s, p) => s + p.points, 0) !== win.total || win.total !== Math.round(target[side] * 100)) displayError += 1;
        if (shown.some((points, i) => Math.abs(points - 100 * exact[i]) >= 1)) displayError += 1;
      }
    }
  }
  // Les affiches de la journée viennent d'une grille arrondie hors ligne : l'écart toléré est celui de cet arrondi.
  check(`explication : point de départ + quatre parts = prédiction (${pairs} affiches)`, sumError < 2e-4, `écart max ${sumError.toExponential(2)}`);
  check("explication : chaque part se compense entre les trois issues", massError < 1e-12);
  check("explication : les points affichés s'additionnent exactement, à moins d'un point de leur valeur", displayError === 0);
  check("explication : recevoir aide toujours l'équipe à domicile", homeAdvantageWrong === 0);

  // Deux clubs moyens : seul le domicile joue. Le nom des clubs et l'ordre du calcul n'entrent pas en compte.
  const average = { ...params.teams[clubs[0]], att: 0, def: 0, priorAtt: 0, priorDef: 0 };
  const neutral = explainPrediction({ ...params, teams: { A: average, B: average } }, "A", "B")!;
  const alone = EXPLANATION_FACTORS.every((f) => f === "home" || Math.abs(neutral.contributions[f].home) < 1e-12);
  check("explication : deux clubs moyens partent à égalité, seul le domicile les sépare", alone && Math.abs(neutral.baseline.home - neutral.baseline.away) < 1e-12);

  const omSide = omFixture.home === "Marseille" ? "home" : "away";
  const sentence = explanationSentence(explainWin(explainPrediction(params, omFixture.home, omFixture.away)!, omSide, predicted[omSide]), "l'OM");
  check("explication : la phrase dit « selon le modèle »", sentence.startsWith("Selon le modèle"), sentence);
  check(
    "explication : Ligue 1 uniquement, rien hors du modèle",
    explainPrediction(params, "Marseille", "Olympiacos") === null && buildSimulationModelData(params, "Marseille", "Olympiacos").explanation === undefined,
  );
}

// 14. La règle qui bascule : avant / après un but ou un carton rouge, jamais après un but refusé.
{
  let wrongDirection = 0;
  let wrongMoment = 0;
  let annulledSeen = 0;
  let annulledKept = 0;
  let seen = { goal: 0, red: 0 };
  for (let seed = 1; seed <= 1000; seed++) {
    const m = runSimulation(calibratedInput, seed);
    const refused = new Set(m.events.filter((e) => e.type === "var" && e.varOverturned).map((e) => e.varTargetId));
    annulledSeen += refused.size;
    for (const e of m.events) {
      if (!e.team || (e.type !== "goal" && e.type !== "red")) continue;
      const shownAt = Math.ceil(e.t);
      const point = lastTurningPoint(m, shownAt)!;
      if (refused.has(e.id)) {
        if (point?.event.id === e.id) annulledKept += 1;
        continue;
      }
      // Deux faits dans la même minute : l'instantané les montre ensemble, on ne juge que les minutes à un seul fait.
      const sameMinute = m.events.filter((o) => (o.type === "goal" || o.type === "red") && !refused.has(o.id) && Math.ceil(o.t) === shownAt);
      if (sameMinute.length > 1) continue;
      seen = { ...seen, [e.type]: seen[e.type] + 1 };
      if (point.event.id !== e.id || point.shownAt !== shownAt || point.before !== m.frames[shownAt - 1].winProbability) wrongMoment += 1;
      // À minute égale : dans les dernières secondes, le temps écoulé peut peser plus qu'un but qui ne sauve rien.
      const without = winProbabilityAt(m, m.events.filter((o) => o !== e && o.varTargetId !== e.id), shownAt);
      const gain = m.frames[shownAt].winProbability[e.team] - without[e.team];
      if (e.type === "goal" ? gain < -1e-9 : gain > 1e-9) wrongDirection += 1;
    }
  }
  check(`bascule : elle part de la position affichée juste avant (${seen.goal} buts, ${seen.red} rouges)`, wrongMoment === 0 && seen.red > 0);
  check("bascule : à minute égale, un but n'enlève jamais de probabilité à son équipe, un rouge n'en donne jamais", wrongDirection === 0);
  check(`bascule : un but refusé n'en est pas une (${annulledSeen} buts refusés)`, annulledSeen > 0 && annulledKept === 0);

  const point = lastTurningPoint(runSimulation(calibratedInput, 1), 200)!;
  const visible = (speed: number, seconds: number) => isSwinging(point, point.shownAt + seconds * speed, speed);
  check("bascule : hachures visibles 1,2 s réelle à ×1, ×2 et ×4, jamais à ×10", [1, 2, 4].every((s) => visible(s, 0) && visible(s, 1.19) && !visible(s, 1.21)) && !visible(10, 0) && !swingsAt(10));

  const p = (home: number, draw: number) => ({ home, draw, away: 1 - home - draw });
  const near = (zones: { from: number; to: number }[], expected: number[][]) =>
    zones.length === expected.length && zones.every((z, i) => Math.abs(z.from - expected[i][0]) + Math.abs(z.to - expected[i][1]) < 1e-9);
  check(
    "bascule : zones balayées exactes, séparées, fusionnées ou absentes",
    near(sweptZones(p(0.4, 0.3), p(0.5, 0.3)), [[0.4, 0.5], [0.7, 0.8]]) &&
      near(sweptZones(p(0.5, 0.3), p(0.4, 0.3)), [[0.4, 0.5], [0.7, 0.8]]) &&
      near(sweptZones(p(0.4, 0.2), p(0.7, 0.2)), [[0.4, 0.9]]) &&
      near(sweptZones(p(0.4, 0.3), p(0.4, 0.3)), []),
  );
}

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
