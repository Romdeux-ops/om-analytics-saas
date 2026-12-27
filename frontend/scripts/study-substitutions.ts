/**
 * Étudie les remplacements d'un entraîneur sur ses matchs de la saison, puis compare réel et simulé.
 *
 * Usage, depuis `frontend/` : `bun scripts/study-substitutions.ts [--cache <dossier>] [--dry]`
 *   Écrit `src/lib/simulation/habits/marseille.json` (lu par le simulateur) et `docs/changements-om-resultats.md`.
 *   `--dry` : affiche sans rien écrire.
 *
 * Source : résumés de match d'ESPN, matchs de l'OM seulement. Chaque match terminé est lu une seule fois, puis
 * gardé dans un dossier temporaire HORS du dépôt. Seules des tendances agrégées sont écrites dans le dépôt.
 * À relancer une fois par mois environ. Si l'entraîneur change : modifier `TEAM.coach` et `TEAM.since`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { currentSeasonYear } from "@om/db/season";
import { ESPN_LEAGUES, fetchEspn, type EspnLeague } from "@/src/lib/data/match-sheets";
import { choicesOf, crossValidate, estimateHabits, PRIORS, windowsOf, type StudiedChange, type StudiedMatch } from "@/src/lib/simulation/habits/estimate";
import { HALF_TIME, moveOf, roleOf, scoreState, stakeOf } from "@/src/lib/simulation/habits/model";
import { habitPolicy } from "@/src/lib/simulation/habits/policy";
import { readStudiedMatch, type EspnSummary, type MatchHeader } from "@/src/lib/simulation/habits/read-match";
import { replay } from "@/src/lib/simulation/habits/replay";
import { MOVES, SCORE_STATES, STAKES, type CoachHabits, type ScoreState, type Stake } from "@/src/lib/simulation/habits/types";
import { generalPolicy } from "@/src/lib/simulation/substitutions";
import type { SimPlayer } from "@/src/lib/simulation";
import type { PlayerPosition } from "@/src/lib/types/lineup";

/** L'équipe étudiée. `since` : premier jour de l'entraîneur, ses prédécesseurs sont écartés. */
const TEAM = { espnId: "176", club: "Marseille", coach: "Bruno Génésio", since: "2026-07-01", file: "marseille.json" };
const DAY_MS = 86_400_000;
const PAUSE_MS = 700;
const REPLAYS = 1000;

const dry = process.argv.includes("--dry");
const cacheArg = process.argv.indexOf("--cache");
const cacheDir = cacheArg > 0 ? process.argv[cacheArg + 1] : join(tmpdir(), "om-analytics-changements");
mkdirSync(cacheDir, { recursive: true });

// ---------------------------------------------------------------- lecture

interface Fixture { id: string; date: string; league: EspnLeague; opponentId: string }
interface Schedule {
  events?: { id: string; date: string; season?: { year: number }; competitions: { status: { type: { completed: boolean } }; competitors: { team: { id: string } }[] }[] }[];
}

async function finishedMatches(): Promise<Fixture[]> {
  const season = currentSeasonYear();
  const fixtures: Fixture[] = [];
  for (const league of Object.values(ESPN_LEAGUES)) {
    const { events = [] } = await fetchEspn<Schedule>(league, `teams/${TEAM.espnId}/schedule?season=${season}`);
    for (const { id, date, season: own, competitions: [game] } of events) {
      // La source corrige parfois une feuille dans les heures qui suivent : on lui laisse une journée.
      const settled = game?.status.type.completed && Date.now() - Date.parse(date) > DAY_MS;
      const opponentId = game?.competitors.find((c) => c.team.id !== TEAM.espnId)?.team.id;
      if (settled && opponentId && (own?.year ?? season) === season) fixtures.push({ id, date, league, opponentId });
    }
  }
  return fixtures.sort((a, b) => a.date.localeCompare(b.date));
}

async function readSummary({ id, league }: Fixture): Promise<EspnSummary> {
  const path = join(cacheDir, `${id}.json`);
  if (!existsSync(path)) {
    writeFileSync(path, JSON.stringify(await fetchEspn<EspnSummary>(league, `summary?event=${id}`)));
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

const LINES: Record<string, PlayerPosition> = { G: "GK", D: "DEF", M: "MID", F: "FWD" };
const roster = await fetchEspn<{ athletes?: { id: string; position?: { abbreviation?: string } }[] }>("fra.1", `teams/${TEAM.espnId}/roster`);
const positions = new Map((roster.athletes ?? []).flatMap((a) => (LINES[a.position?.abbreviation ?? ""] ? [[a.id, LINES[a.position!.abbreviation!]] as const] : [])));

const matches: StudiedMatch[] = [];
const opponents: StudiedMatch[] = [];
const skipped: string[] = [];
let previous: string | null = null;
for (const fixture of await finishedMatches()) {
  const { id, date, league, opponentId } = fixture;
  const header: MatchHeader = { id, date, competition: league, restDays: previous ? (Date.parse(date) - Date.parse(previous)) / DAY_MS : null };
  previous = date;
  if (date.slice(0, 10) < TEAM.since) continue;
  try {
    const summary = await readSummary(fixture);
    matches.push(readStudiedMatch(header, summary, TEAM.espnId, positions));
    opponents.push(readStudiedMatch(header, summary, opponentId, new Map()));
  } catch (error) {
    skipped.push(`${date.slice(0, 10)} (${id}) : ${(error as Error).message}`);
    matches.length = opponents.length = Math.min(matches.length, opponents.length);
  }
}
if (matches.length < 5) throw new Error(`${matches.length} matchs lisibles : trop peu pour une étude`);

const habits = estimateHabits(TEAM, matches, opponents);

// ---------------------------------------------------------------- mesures

const fr = (value: number, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits).replace(".", ",") : "—");
const mean = (list: readonly number[]) => list.reduce((s, v) => s + v, 0) / list.length;
const percent = (value: number) => (Number.isFinite(value) ? `${Math.round(100 * value)} %` : "—");
const table = (head: string[], rows: string[][]) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const STATE_LABEL: Record<ScoreState, string> = { trailing: "Mené", level: "Match nul", leading: "Un but d'avance", leadingWide: "Deux buts ou plus" };
const nameOf = (id: string) => habits.players[id]?.name ?? id;

/** Une ligne de changements par match, réelle ou simulée. */
type Season = StudiedChange[][];
const realSeason: Season = matches.map((m) => m.changes);
/** Premier changement voulu : ni blessure, ni première période. */
const firstMinutes = (season: Season) => season.flatMap((c) => c.find((x) => !x.injury && x.minute >= HALF_TIME)?.minute ?? []);

const SITUATIONS: [string, (m: StudiedMatch) => boolean][] = [
  ["Tous les matchs", () => true],
  ["Domicile", (m) => m.isHome],
  ["Extérieur", (m) => !m.isHome],
  ["Ligue 1", (m) => m.competition === ESPN_LEAGUES.ligue1],
  ["Europa League", (m) => m.competition === ESPN_LEAGUES.europa],
  ["Coupe de France", (m) => m.competition === ESPN_LEAGUES.coupe],
  ["4 jours de repos ou moins", (m) => m.restDays !== null && m.restDays <= 4.5],
  ["Plus de 4 jours", (m) => m.restDays !== null && m.restDays > 4.5],
];
const situationRow = (list: readonly StudiedMatch[]) => {
  const season = list.map((m) => m.changes);
  const windows = season.map((c) => windowsOf(c).length);
  return [String(list.length), fr(mean(season.map((c) => c.length))), fr(mean(windows)), fr(mean(season.flat().map((c) => c.minute))), fr(mean(firstMinutes(season)))];
};

const tally = (keys: readonly string[]) => [...keys.reduce((map, k) => map.set(k, (map.get(k) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
const changes = realSeason.flat();
const startsOf = (id: string) => matches.filter((m) => m.starters.some((p) => p.id === id)).length;
const benchedOf = (id: string) => matches.filter((m) => m.bench.some((p) => p.id === id)).length;
const minutesByState = (list: readonly StudiedMatch[], state: ScoreState) => list.flatMap((m) => m.changes).filter((c) => scoreState(c.lead) === state).map((c) => c.minute);

// ---------------------------------------------------------------- réel contre simulé

/** Chaque match est rejoué avec les habitudes tirées des AUTRES matchs : il ne se prédit pas lui-même. */
const withoutMatch = matches.map((m, i) => estimateHabits(TEAM, matches.filter((o) => o !== m), opponents.filter((_, k) => k !== i)));
const simulate = (kind: "habits" | "general"): Season[] =>
  Array.from({ length: REPLAYS }, (_, run) =>
    matches.map((m, i) =>
      replay(m, (rng) => (kind === "habits" ? habitPolicy(withoutMatch[i], m.isHome, rng) : generalPolicy(rng, m.bench.length)), run * matches.length + i + 1),
    ),
  );
const simulated = simulate("habits");
const general = simulate("general");

const playersById = new Map<string, SimPlayer>(matches.flatMap((m) => [...m.starters, ...m.bench]).map((p) => [p.id, p]));
const moveShare = (season: Season, move: (typeof MOVES)[number]) => {
  const all = season.flat();
  return all.filter((c) => moveOf(roleOf(habits, playersById.get(c.out)!), roleOf(habits, playersById.get(c.in)!)) === move).length / all.length;
};
const between = (season: Season, from: number, to: number) => season.flat().filter((c) => c.minute >= from && c.minute <= to).length / season.flat().length;
const only = (season: Season, keep: (m: StudiedMatch) => boolean) => season.filter((_, i) => keep(matches[i]));
const inState = (season: Season, state: ScoreState) => season.flat().filter((c) => scoreState(c.lead) === state);

const MEASURES: [string, (season: Season) => number, (v: number) => string][] = [
  ["Changements par match", (s) => mean(s.map((c) => c.length)), fr],
  ["Fenêtres par match", (s) => mean(s.map((c) => windowsOf(c).length)), fr],
  ["Minute moyenne", (s) => mean(s.flat().map((c) => c.minute)), fr],
  ["Premier changement voulu", (s) => mean(firstMinutes(s)), fr],
  ["Part avant la 60e", (s) => between(s, 1, 59), percent],
  ["Part de la 60e à la 69e", (s) => between(s, 60, 69), percent],
  ["Part de la 70e à la 79e", (s) => between(s, 70, 79), percent],
  ["Part à partir de la 80e", (s) => between(s, 80, 99), percent],
  ...SITUATIONS.slice(1, 5).map(([label, keep]): [string, (s: Season) => number, (v: number) => string] => [`Changements par match, ${label.toLowerCase().replace("ligue", "Ligue").replace("europa league", "Europa League")}`, (s) => mean(only(s, keep).map((c) => c.length)), fr]),
  ...SCORE_STATES.flatMap((state): [string, (s: Season) => number, (v: number) => string][] => [
    [`Changements par match, ${STATE_LABEL[state].toLowerCase()}`, (s) => inState(s, state).length / matches.length, (v) => fr(v, 2)],
    [`Minute moyenne, ${STATE_LABEL[state].toLowerCase()}`, (s) => mean(inState(s, state).map((c) => c.minute)), fr],
  ]),
  ["Même rôle", (s) => moveShare(s, "sameRole"), percent],
  ["Plus offensif", (s) => moveShare(s, "forward"), percent],
  ["Plus défensif", (s) => moveShare(s, "back"), percent],
  ["Central pour un autre rôle, ou latéral pour un central", (s) => moveShare(s, "centreBack"), percent],
  ["Défenseur remplacé par un joueur plus offensif", (s) => moveShare(s, "openDefence"), percent],
  ["Avant-centre remplacé par un milieu axial ou un défenseur", (s) => moveShare(s, "strikerBack"), percent],
];
const quantile = (values: number[], q: number) => [...values].sort((a, b) => a - b)[Math.round(q * (values.length - 1))];
let outside = 0;
const comparison = MEASURES.map(([label, measure, format]) => {
  const values = simulated.map(measure).filter(Number.isFinite);
  const real = measure(realSeason);
  const [low, high] = [quantile(values, 0.05), quantile(values, 0.95)];
  const inside = real >= low - 1e-9 && real <= high + 1e-9;
  if (!inside) outside += 1;
  return [label, format(real), format(mean(values)), `${format(low)} à ${format(high)}`, inside ? "oui" : "**non**", format(mean(general.map(measure).filter(Number.isFinite)))];
});

/** Sorties choisies d'un joueur selon le score, sur les changements faits pendant qu'il était sur le terrain. */
const REGULAR_STARTS = 10;
const STAKE_LABEL: Record<Stake, string> = { trailing: "Mené", level: "Match nul", ahead: "Devant" };
const allChoices = matches.flatMap(choicesOf).filter((c) => !c.forced);
const regulars = Object.keys(habits.players).filter((id) => startsOf(id) >= REGULAR_STARTS).sort((a, b) => startsOf(b) - startsOf(a));
const stakeRow = (id: string) => [nameOf(id), String(startsOf(id)), ...STAKES.flatMap((stake) => {
  const chances = allChoices.filter((c) => stakeOf(c.lead) === stake && c.onPitch.some((p) => p.id === id));
  const simulatedExits = mean(simulated.map((s) => s.flat().filter((c) => c.out === id && stakeOf(c.lead) === stake).length));
  return [`${chances.filter((c) => c.out.id === id).length} sur ${chances.length}`, fr(simulatedExits)];
})];

/** Parmi les vrais changements d'un match, combien la simulation en retrouve-t-elle en moyenne ? */
function recovered(seasons: Season[], key: (c: StudiedChange) => string) {
  let hits = 0;
  for (const season of seasons) season.forEach((sim, i) => {
    const real = new Set(matches[i].changes.map(key));
    hits += new Set(sim.map(key).filter((k) => real.has(k))).size;
  });
  return hits / seasons.length / changes.length;
}
const RECOVERED: [string, (c: StudiedChange) => string][] = [["Joueur sorti", (c) => c.out], ["Joueur entré", (c) => c.in], ["Duo exact", (c) => `${c.out}>${c.in}`]];
const playerRow = (key: "out" | "in", id: string) => {
  const count = (s: Season) => s.flat().filter((c) => c[key] === id).length;
  return [nameOf(id), String(count(realSeason)), fr(mean(simulated.map(count))), fr(mean(general.map(count)))];
};

// ---------------------------------------------------------------- rapport

const cv = [0.5, 1, 2, 3, 4, 6, 10, 1e9].map((prior) => ({ prior, ...crossValidate(matches, { timing: prior, leaves: prior, leavesByStake: prior, enters: prior }) }));
const recent = Math.floor(matches.length / 2);
const report = `# Remplacements de l'OM : résultats de l'étude

Fichier généré par \`bun scripts/study-substitutions.ts\` depuis \`frontend/\`. Ne pas modifier à la main. Lecture et méthode :
[changements-om.md](changements-om.md).

${habits.matches} matchs dirigés par ${TEAM.coach}, du ${habits.from} au ${habits.through}. Source : résumés de match d'ESPN. Seules des
tendances agrégées figurent ici.${skipped.length ? `\n\nMatchs écartés : ${skipped.join(" ; ")}.` : ""}

## Nombre et minutes

${table(["OM", "Matchs", "Changements par match", "Fenêtres", "Minute moyenne", "Premier changement voulu"], SITUATIONS.map(([label, keep]) => [label, ...situationRow(matches.filter(keep))]))}

${table(["Tous les matchs", "Matchs", "Changements par match", "Fenêtres", "Minute moyenne", "Premier changement voulu"], [["OM", ...situationRow(matches)], ["Adversaires", ...situationRow(opponents)], [`OM, ${recent} premiers matchs`, ...situationRow(matches.slice(0, recent))], [`OM, ${matches.length - recent} derniers`, ...situationRow(matches.slice(recent))], [`Adversaires, ${matches.length - recent} derniers`, ...situationRow(opponents.slice(recent))]])}

Une fenêtre regroupe les changements d'un même arrêt de jeu, mi-temps comprise. Plus petit écart entre deux fenêtres de l'OM : ${habits.timing.minGap.minutes} minutes (${habits.timing.minGap.cases} cas). « Voulu » : ni blessure, ni première période.

${table(["Changements dans le match", "OM", "Adversaires"], [0, 1, 2, 3, 4, 5].map((n) => [String(n), ...[matches, opponents].map((l) => String(l.filter((m) => m.changes.length === n).length))]))}

${table(["Joueurs par fenêtre", "OM", "Adversaires"], [1, 2, 3, 4, 5].map((n) => [String(n), ...[matches, opponents].map((l) => String(l.flatMap((m) => windowsOf(m.changes)).filter((w) => w.length === n).length))]))}

## Selon le score au moment du changement

${table(["Score", "OM : changements", "OM : minute moyenne", "Adversaires : changements", "Adversaires : minute moyenne"], SCORE_STATES.map((s) => [STATE_LABEL[s], ...[matches, opponents].flatMap((l) => { const m = minutesByState(l, s); return [String(m.length), fr(mean(m))]; })]))}

Blessures signalées par la source : ${changes.filter((c) => c.injury).length} changements sur ${changes.length} pour l'OM, ${opponents.flatMap((m) => m.changes).filter((c) => c.injury).length} sur ${opponents.flatMap((m) => m.changes).length} pour les adversaires.
Avant la pause : ${changes.filter((c) => c.minute < HALF_TIME).length} et ${opponents.flatMap((m) => m.changes).filter((c) => c.minute < HALF_TIME).length}. À la pause : ${changes.filter((c) => c.minute === HALF_TIME).length} et ${opponents.flatMap((m) => m.changes).filter((c) => c.minute === HALF_TIME).length}.

## Les joueurs

${table(["Sort", "Fois", "Titularisations"], tally(changes.map((c) => c.out)).filter(([, n]) => n >= 3).map(([id, n]) => [nameOf(id), String(n), String(startsOf(id))]))}

${table(["Entre", "Fois", "Présences sur le banc"], tally(changes.map((c) => c.in)).filter(([, n]) => n >= 3).map(([id, n]) => [nameOf(id), String(n), String(benchedOf(id))]))}

Titulaires au moins dix fois et sortis au plus deux fois : ${Object.keys(habits.players).filter((id) => startsOf(id) >= 10 && changes.filter((c) => c.out === id).length <= 2).map((id) => `${nameOf(id)} (${changes.filter((c) => c.out === id).length} sur ${startsOf(id)})`).join(", ")}.

${table(["Duo (sort → entre)", "Fois", "Fois où les deux étaient disponibles"], tally(changes.map((c) => `${c.out}>${c.in}`)).filter(([, n]) => n >= 3).map(([key, n]) => { const [out, incoming] = key.split(">"); return [`${nameOf(out)} → ${nameOf(incoming)}`, String(n), String(matches.filter((m) => m.starters.some((p) => p.id === out) && m.bench.some((p) => p.id === incoming)).length)]; }))}

## Réel contre simulé

${REPLAYS} saisons simulées. Chaque match est rejoué avec ses vrais joueurs et son vrai score minute par minute, mais avec des habitudes
tirées des ${matches.length - 1} autres matchs. « Dans la fourchette » : le réel tombe entre les bornes de 90 % des saisons simulées. Dernière colonne :
les règles générales, celles des adversaires.

${table(["Mesure", "Réel", "Simulé", "Fourchette à 90 %", "Dans la fourchette", "Règles générales"], comparison)}

${MEASURES.length - outside} mesures sur ${MEASURES.length} sont dans la fourchette.

${table(["Vrais changements retrouvés, en moyenne", "Habitudes de l'OM", "Règles générales"], RECOVERED.map(([label, key]) => [label, percent(recovered(simulated, key)), percent(recovered(general, key))]))}

${table(["Sorties sur la saison", "Réel", "Simulé", "Règles générales"], tally(changes.map((c) => c.out)).slice(0, 10).map(([id]) => playerRow("out", id)))}

${table(["Entrées sur la saison", "Réel", "Simulé", "Règles générales"], tally(changes.map((c) => c.in)).slice(0, 10).map(([id]) => playerRow("in", id)))}

## Les titulaires réguliers selon le score

${table(["Joueur", "Titularisations", ...STAKES.flatMap((s) => [`${STAKE_LABEL[s]} : sorties`, "Simulé"])], regulars.map(stakeRow))}

« 1 sur 16 » : sorti une fois, sur 16 changements choisis (hors blessure) pendant qu'il était sur le terrain. « Simulé » :
sorties par saison simulée, à comparer au premier nombre.

## Réglage du retour vers la moyenne

Vraisemblance (log) d'un match que l'estimation n'a pas vu : plus c'est haut, mieux c'est. Valeurs retenues : ${PRIORS.timing}
pour les minutes, ${PRIORS.leaves} pour les sortants (${PRIORS.leavesByStake} pour l'effet du score sur chacun), ${PRIORS.enters} pour les entrants.

${table(["Cas moyens ajoutés", "Minutes", "Sortants", "Entrants"], cv.map((r) => [r.prior > 1e6 ? "Aucune habitude" : fr(r.prior, r.prior < 1 ? 1 : 0), fr(r.timing), fr(r.leaves), fr(r.enters)]))}
`;

/** Trois décimales suffisent, et gardent des différences lisibles d'une étude à l'autre. */
const rounded = (h: CoachHabits) => JSON.stringify(h, (_, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v), 1) + "\n";

if (dry) console.log(report);
else {
  const frontend = fileURLToPath(new URL("..", import.meta.url));
  writeFileSync(join(frontend, "src/lib/simulation/habits", TEAM.file), rounded(habits));
  writeFileSync(join(frontend, "../docs/changements-om-resultats.md"), report);
  console.log(`✓ ${matches.length} matchs étudiés, ${changes.length} changements. ${MEASURES.length - outside}/${MEASURES.length} mesures simulées dans la fourchette.`);
}
for (const line of skipped) console.error(`✗ écarté : ${line}`);
