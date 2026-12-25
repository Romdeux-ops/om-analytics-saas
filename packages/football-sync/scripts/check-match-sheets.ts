/**
 * Contrôles de l'archive des feuilles de match, sur des feuilles factices au format d'ESPN.
 * Usage : `bun run sheets:check`. Toutes les migrations sont rejouées sur une base embarquée (PGlite), sans réseau.
 */
import { getMatchSheets } from "@om/db";
import { absencesFrom, sheetAppearances, type EspnSheetEntry, type EspnSheetSide } from "@om/db/match-sheet";
import { createSupabaseTestDb } from "@om/db/testing";
import { espnMonths, type FinishedMatch } from "../src/espn";
import { absenceShares, archiveMatchSheets } from "../src/match-sheets";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const change = (minute: string) => ({ clock: { displayValue: minute }, substitution: true });
const red = (minute: string) => ({ clock: { displayValue: minute }, redCard: true });
const entry = (id: string, starter: boolean, extra: Partial<EspnSheetEntry> & { goals?: number } = {}): EspnSheetEntry => {
  const { goals = 0, ...rest } = extra;
  return {
    starter,
    subbedIn: false,
    subbedOut: false,
    athlete: { id, displayName: `Joueur ${id}` },
    stats: [{ name: "totalGoals", value: goals }],
    ...rest,
  };
};
/** Onze titulaires `<préfixe>0` à `<préfixe>10`, plus un banc ; `changes` remplace des lignes par identifiant. */
function side(homeAway: "home" | "away", prefix: string, changes: EspnSheetEntry[] = [], without: string[] = []): EspnSheetSide {
  const ids = Array.from({ length: 14 }, (_, i) => `${prefix}${i}`).filter((id) => !without.includes(id));
  const replaced = new Map(changes.map((c) => [c.athlete!.id!, c]));
  return { homeAway, formation: "4-3-3", roster: ids.map((id, i) => replaced.get(id) ?? entry(id, i < 11)) };
}

// --- Temps de jeu --------------------------------------------------------------
const minutesOf = (e: EspnSheetEntry) => sheetAppearances({ homeAway: "home", roster: [e] })[0].minutes;
const refused = (e: EspnSheetEntry) => {
  try {
    minutesOf(e);
    return false;
  } catch {
    return true;
  }
};
check("titulaire tout le match : 90", minutesOf(entry("x", true)) === 90);
check("resté sur le banc : 0", minutesOf(entry("x", false)) === 0);
check("titulaire sorti à la 59e : 59", minutesOf(entry("x", true, { subbedOut: true, plays: [change("59'")] })) === 59);
check("entré à la 59e : 31", minutesOf(entry("x", false, { subbedIn: true, plays: [change("59'")] })) === 31);
check("entré à la 66e, ressorti à la 77e : 11", minutesOf(entry("x", false, { subbedIn: true, subbedOut: true, plays: [change("66'"), change("77'")] })) === 11);
check("entré à 90'+1' : 1", minutesOf(entry("x", false, { subbedIn: true, plays: [change("90'+1'")] })) === 1);
check("sorti à 45'+2' : 45", minutesOf(entry("x", true, { subbedOut: true, plays: [change("45'+2'")] })) === 45);
check("expulsé à la 66e : 66", minutesOf(entry("x", true, { plays: [red("66'")] })) === 66);
check("expulsé depuis le banc : 0", minutesOf(entry("x", false, { plays: [red("80'")] })) === 0);
check("sortie sans minute : refusé", refused(entry("x", true, { subbedOut: true })));
check("expulsion sans minute : refusée", refused(entry("x", true, { stats: [{ name: "totalGoals", value: 0 }, { name: "redCards", value: 1 }] })));
check("buts absents : refusé", refused(entry("x", true, { stats: [] })));

// --- Parts absentes, vérifiées à la main -----------------------------------------
const past = [
  [{ id: "a", name: "A", starter: true, minutes: 90, goals: 2 }, { id: "b", name: "B", starter: true, minutes: 60, goals: 1 }, { id: "c", name: "C", starter: false, minutes: 30, goals: 0 }],
  [{ id: "a", name: "A", starter: true, minutes: 90, goals: 1 }, { id: "b", name: "B", starter: true, minutes: 90, goals: 0 }, { id: "d", name: "D", starter: false, minutes: 0, goals: 0 }],
];
const absent = absencesFrom(new Set(["b", "c"]), past);
check("A absent : 180 minutes sur 360 et 3 buts sur 4", absent.minutesShare === 0.5 && absent.goalsShare === 0.75);
check("un joueur jamais entré n'est pas compté absent", absent.players.map((p) => p.id).join() === "a");
check("personne ne manque : 0, pas « inconnu »", absencesFrom(new Set(["a", "b", "c"]), past).minutesShare === 0);
const none = absencesFrom(new Set(["a"]), []);
check("premier match : parts inconnues", none.minutesShare === null && none.goalsShare === null);

// --- Archivage -------------------------------------------------------------------
const pg = await createSupabaseTestDb();
const match = (n: number, date: string, home: string, away: string): FinishedMatch => ({ sourceId: `espn:${n}`, kickoff: new Date(date), home, away });
const matches = [
  match(1, "2026-08-22T19:00:00Z", "Marseille", "Lyon"),
  match(2, "2026-08-29T19:00:00Z", "Brest", "Marseille"),
  match(3, "2026-09-05T19:00:00Z", "Marseille", "Lille"),
  match(4, "2026-09-12T19:00:00Z", "Nice", "Marseille"),
];
const scorer = entry("m9", true, { goals: 2 });
const rosters: Record<string, EspnSheetSide[]> = {
  "espn:1": [side("home", "m", [scorer]), side("away", "l")],
  "espn:2": [side("home", "b"), side("away", "m")],
  // m9, seul buteur, n'est pas sur la feuille : m11 débute à sa place.
  "espn:3": [side("home", "m", [], ["m9"]), side("away", "i")],
  "espn:4": [side("home", "n"), side("away", "m")],
};
let requests = 0;
let down = "";
const source = async (id: string) => {
  requests += 1;
  if (id === down) throw new Error("HTTP 503");
  return rosters[id];
};
const now = new Date("2026-09-13T12:00:00Z");
const rows = () => getMatchSheets(pg.db, matches.map((m) => m.sourceId));

down = "espn:2";
const first = await archiveMatchSheets(pg.db, matches, source, now);
check("match terminé depuis moins de 24 h : pas encore archivé", first.expected === 3 && requests === 3);
check("source en panne sur un match : signalé, les autres archivés", first.archived === 2 && first.failures.length === 1 && first.failures[0].includes("503"));
check("match précédent manquant : aucune part publiée pour cette équipe", absenceShares(matches, await rows()).every((s) => s.team !== "Marseille"));

down = "";
requests = 0;
const second = await archiveMatchSheets(pg.db, matches, source, now);
check("passage suivant : seul le match manquant est relu", second.archived === 1 && requests === 1 && second.failures.length === 0);
const before = JSON.stringify(await rows());
requests = 0;
const third = await archiveMatchSheets(pg.db, matches, source, now);
check("rejoué : aucune requête, aucun doublon, rien de modifié", third.archived === 0 && requests === 0 && JSON.stringify(await rows()) === before);

const stored = await rows();
const om = stored.find((r) => r.sourceId === "espn:1" && r.team === "Marseille")!;
check("deux lignes par match, saison et adversaire", stored.length === 6 && om.season === "2627" && om.opponent === "Lyon" && om.side === "home");
check("onze titulaires, banc et buts conservés", om.players.filter((p) => p.starter).length === 11 && om.players.length === 14 && om.players.find((p) => p.id === "m9")?.goals === 2);
const omShares = absenceShares(matches, stored).filter((s) => s.team === "Marseille");
const [, third3] = omShares;
check("premier match de la saison : pas de part", omShares.map((s) => s.sourceId).join() === "espn:2,espn:3");
check("m9 absent au 3e match : 180 minutes sur 1 980, tous les buts", Math.abs(third3.minutesShare - 180 / 1980) < 1e-12 && third3.goalsShare === 1);

const broken = { ...matches[3], kickoff: new Date("2026-09-10T19:00:00Z") };
rosters["espn:4"] = [side("home", "n"), { homeAway: "away" }];
const partial = await archiveMatchSheets(pg.db, [broken], source, now);
check("feuille incomplète : rien d'écrit, pas même l'autre équipe", partial.failures.length === 1 && (await rows()).length === 6);

check("mois interrogés : à cheval sur deux années", espnMonths(new Date("2026-12-28T12:00:00Z"), new Date("2027-01-03T12:00:00Z")).join() === "202612,202701");

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
