/**
 * Contrôles de « La course à l'Europe » : calcul de la projection, publication et écriture seule.
 * Usage : `bun run season:check-projection`. La vraie migration tourne sur une base embarquée (PGlite).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getSeasonProjections, type SnapshotStanding } from "@om/db";
import { createTestDb } from "@om/db/testing";
import { learnPaceError, projectTopPlaces, type ProjectedClub } from "@om/match-model/fit";
import { loadHistory } from "@om/match-model/history";
import { DRAWS, MIN_PLAYED, buildSeasonProjection, publishSeasonProjection } from "../src/season-projection";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}
async function refusal(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    const e = error as { message?: string; cause?: { message?: string } };
    return e.cause?.message ?? e.message ?? String(error);
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Classement fictif de 18 clubs : `points[i]` pour le (i + 1)e, l'OM à la place `om`. */
const POINTS = [35, 27, 24, 23, 23, 23, 22, 22, 21, 20, 18, 17, 15, 14, 12, 11, 9, 7];
const standings = (played = 14, om = 2, points: readonly number[] = POINTS): SnapshotStanding[] =>
  points.map((p, i) => ({
    rank: i + 1, clubName: i + 1 === om ? "Marseille" : `Club ${String(i + 1).padStart(2, "0")}`, played, won: Math.floor(p / 3), drawn: p % 3, lost: 0,
    goalsFor: 40 - i, goalsAgainst: 20 + i, points: p,
  }));

console.log("— Calcul —");
const paceError = learnPaceError(loadHistory(), "2627");
const clubs: ProjectedClub[] = standings().map((r) => ({ club: r.clubName, rank: r.rank, points: r.points, played: r.played, goalDifference: r.goalsFor - r.goalsAgainst }));
const base = projectTopPlaces({ clubs, places: 3, paceError });
check("les probabilités des 18 clubs totalisent 3 places", Math.abs(Object.values(base).reduce((a, b) => a + b, 0) - 3) < 1e-9);
const docked = (extra: Partial<ProjectedClub>) =>
  projectTopPlaces({ clubs: clubs.map((c) => (c.club === "Marseille" ? { ...c, points: c.points - 1, ...extra } : c)), places: 3, paceError }).Marseille;
const omEarned = clubs.find((c) => c.club === "Marseille")!.points;
check("un point retiré coûte des chances, mais ne ralentit pas le rythme", docked({}) < docked({ earned: omEarned }) && docked({ earned: omEarned }) < base.Marseille);
check("deux calculs identiques, et l'ordre reçu ne change rien", same(base, projectTopPlaces({ clubs: [...clubs].reverse(), places: 3, paceError })));
check("plus de points, plus de chances", clubs.every((c, i) => i === 0 || c.points === clubs[i - 1].points || base[c.club] <= base[clubs[i - 1].club]));
const [seedA, seedB] = [1, 2].map((seed) => projectTopPlaces({ clubs, places: 3, paceError, seed, draws: DRAWS }));
const noise = Math.max(...Object.keys(base).map((c) => Math.abs(seedA[c] - seedB[c])));
check("changer la graine déplace le résultat de moins d'un demi-point", noise < 0.005, `${(100 * noise).toFixed(2)} point`);
const finished = projectTopPlaces({ clubs: clubs.map((c) => ({ ...c, played: 34 })), places: 3, paceError });
check("saison terminée : le classement, sans aléa", clubs.every((c) => finished[c.club] === (c.rank <= 3 ? 1 : 0)));
// À un match de la fin : le 4e, à 4 points du 3e, ne peut plus le rattraper ; à 3 points, si.
const late = (gap: number) => projectTopPlaces({
  clubs: clubs.map((c) => ({ ...c, played: 33, points: c.rank <= 3 ? 70 - c.rank : 67 - gap - (c.rank - 4), goalDifference: 50 - c.rank })), places: 3, paceError,
})["Club 04"];
check("un retard impossible à combler vaut 0", late(4) === 0 && late(2) > 0, `4 points : ${late(4)} ; 2 points : ${late(2)}`);
const [short, long] = [paceError(28, 6), paceError(14, 20)];
check("l'erreur du rythme est plausible et propre à chaque moment", short !== long && [short, long].every((e) => e > 0.1 && e < 1), `${long.toFixed(2)} à la J14, ${short.toFixed(2)} à la J28`);
const past = loadHistory().filter((m) => m.season < "2324");
check("l'erreur d'une saison ne dépend que des saisons d'avant", learnPaceError(past, "2324")(14, 20) === learnPaceError(loadHistory(), "2324")(14, 20));

console.log("\n— Publication —");
const migration = readFileSync(join(import.meta.dir, "..", "..", "..", "supabase", "migrations", "20261225120000_season_projections.sql"), "utf8");
const pg = await createTestDb([migration]);
const quiet = async <T>(run: () => Promise<T>) => {
  const log = console.log;
  console.log = () => {};
  try {
    return await run();
  } finally {
    console.log = log;
  }
};
const publish = (rows: SnapshotStanding[]) => quiet(() => publishSeasonProjection(pg.db, rows, 2026));
const read = () => getSeasonProjections(pg.db, "2627");
const count = async () => Number((await pg.query<{ n: number }>("SELECT count(*)::int AS n FROM season_projections"))[0].n);

check(`rien avant ${MIN_PLAYED} matchs joués par chaque club`, !(await publish(standings(MIN_PLAYED - 1))) && (await count()) === 0);
check("première projection publiée, sans valeur précédente", (await publish(standings())) && (await read()).previous === null);
const first = (await read()).latest!;
check("journée, matchs et zone Ligue des champions relus", first.matchday === 14 && first.matchesPlayed === 126 && first.places === 3 && same(first.probabilities.Marseille, buildSeasonProjection(standings(), 2026)!.probabilities.Marseille));
check("classement inchangé : aucune ligne de plus", !(await publish(standings())) && (await count()) === 1);

// Un seul match de la J15 joué, sans l'OM : la projection bouge quand même.
const friday = standings().map((r) => (r.rank === 3 ? { ...r, played: 15, won: r.won + 1, points: r.points + 3 } : r.rank === 18 ? { ...r, played: 15 } : r));
check("un résultat ailleurs suffit à publier, même quand l'OM ne joue pas", await publish(friday));
const during = await read();
check("la chance de l'OM baisse quand son poursuivant gagne", during.latest!.probabilities.Marseille < first.probabilities.Marseille);
check("la valeur précédente est celle de la J14", during.previous?.id === first.id && during.latest!.matchday === 15);
const sunday = standings(15, 2, POINTS.map((p) => p + 1));
await publish(sunday);
const after = await read();
check("en fin de journée, la comparaison reste la J14", (await count()) === 3 && after.previous?.id === first.id && after.latest!.matchesPlayed === 135);
check("une autre saison ne voit pas ces valeurs", (await getSeasonProjections(pg.db, "2728")).latest === null);
check("sans base (dry run) : aucune écriture", !(await quiet(() => publishSeasonProjection(null, standings(16), 2026))) && (await count()) === 3);

console.log("\n— Écriture seule —");
for (const [name, sql] of [
  ["UPDATE", "UPDATE season_projections SET places = 4"],
  ["DELETE", "DELETE FROM season_projections"],
  ["TRUNCATE", "TRUNCATE season_projections"],
] as const) {
  const message = await refusal(() => pg.exec(sql));
  check(`${name} refusé par la base`, message !== null && (await count()) === 3, message ?? "accepté");
}
await pg.exec("INSERT INTO season_projections (season, matchday, matches_played, written_at, standings_hash, code_commit, places, probabilities) VALUES ('2526', 1, 9, '2025-08-20', 'x', 'x', 3, '{}')");
const [{ backdated }] = await pg.query<{ backdated: boolean }>("SELECT written_at < now() - interval '1 hour' AS backdated FROM season_projections WHERE season = '2526'");
check("impossible d'antidater une valeur", backdated === false);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
