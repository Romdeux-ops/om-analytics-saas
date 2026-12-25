/**
 * Contrôles de la feuille de match et du onze probable, sur des données figées.
 * Usage : `bun scripts/check-lineups.ts` depuis `frontend/`.
 */
import { parseMatchSheet, type EspnSheetSide, type SheetSide } from "@om/db/match-sheet";
import { buildProbableLineup } from "@/src/lib/data/lineup";
import { applyCustomLineup } from "@/src/lib/data/match-lineups";
import { availablePlayersOf, staffLineups, withFormation, withStaffLineup } from "@/src/lib/lineup/edit";
import { lineupFromLastMatch, officialLineup, placeStarters } from "@/src/lib/lineup/match-sheet";
import { absenceSourceLabel, originLabel } from "@/src/lib/lineup/origin";
import { areComplete, emptyLineup, lineupFromNames, rosterFromSquad } from "@/src/lib/lineup/typed";
import { rateablePlayersOf } from "@/src/lib/predictions/rateable";
import type { MatchLineups, PlayerPosition, RosterPlayer } from "@/src/lib/types/lineup";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

/** Postes des onze titulaires tels qu'ESPN les publie, relevés sur la Ligue 1 2026-2027. */
const PLACES: Record<string, string> = {
  "4-2-3-1": "G RB LB LM CD-R CD-L AM-R RM F AM AM-L",
  "3-4-2-1": "G RM LM CD-L CD CD-R CM-R CM-L F CF-R CF-L",
  "4-3-3": "G RB LB CM CD-R CD-L RM LM F RF LF",
  "4-4-2": "G RB LB CM-R CD-R CD-L RM CM-L CF-L CF-R LM",
  "4-1-4-1": "G RB LB DM CD-R CD-L RM CM-R F CM-L LM",
  "3-1-4-2": "G RM LM CD CD-R CD-L CM-R SW CF-R CF-L CM-L",
  "5-3-2": "G RB LB CD-L CD CD-R CM-R CM CF-L CF-R CM-L",
  "3-5-2": "G RM LM CD-L CD CD-R CM-R CM-L CF-L CF-R AM",
  "4-5-1": "G RB LB CM-R CD-R CD-L RM CM-L F AM LM",
  "5-4-1": "G RB LB CD-L CD CD-R RM CM-R F CM-L LM",
  "4-2-2-2": "G RB LB CM-R CD-R CD-L AM-R CM-L CF-L CF-R AM-L",
  "3-4-3": "G RM LM CD-L CD CD-R CM-R CM-L F CF-R CF-L",
  "4-1-2-1-2": "G RB LB DM CD-R CD-L RM AM CF-L CF-R LM",
  "4-3-2-1": "G RB LB CM CD-R CD-L CM-L CM-R F CF-R CF-L",
};

/** Équipe factice : les titulaires portent l'identifiant `<préfixe><rang>`, trois remplaçants suivent. */
function espnSide(homeAway: "home" | "away", formation: string, prefix: string, entered: number[] = []): EspnSheetSide {
  const entry = (i: number, place: string, starter: boolean) => ({
    starter,
    subbedIn: entered.includes(i),
    jersey: String(i + 1),
    athlete: { id: `${prefix}${i}`, displayName: `Joueur ${prefix}${i}`, shortName: `J. ${prefix}${i}` },
    position: { abbreviation: place },
  });
  const places = PLACES[formation].split(" ");
  return { homeAway, formation, roster: [...places.map((p, i) => entry(i, p, true)), ...[11, 12, 13].map((i) => entry(i, "SUB", false))] };
}

const player = (id: string, position: PlayerPosition, extra: Partial<RosterPlayer> = {}): RosterPlayer => ({
  id, displayName: `Joueur ${id}`, shortName: id, jersey: 99, position, positionLabel: "Poste", age: 25, nationality: "", headshotUrl: null,
  appearances: 0, subIns: 0, starts: 0, goals: 0, assists: 0, saves: 0, isInjured: false, ...extra,
});

// --- Lecture -----------------------------------------------------------------
const rosters = [espnSide("home", "4-2-3-1", "h"), espnSide("away", "3-4-2-1", "a", [12])];
const sheet = parseMatchSheet(rosters)!;
check("feuille complète : 11 titulaires et 3 remplaçants", sheet.home.starters.length === 11 && sheet.home.bench.length === 3);
check("entrés en jeu : seulement ceux que la feuille signale", sheet.away.enteredIds.join() === "a12" && sheet.home.enteredIds.length === 0);
check("match à venir : pas de feuille", parseMatchSheet([{ homeAway: "home" }, { homeAway: "away" }]) === null && parseMatchSheet(undefined) === null);
const partial = { ...rosters[0], roster: rosters[0].roster!.slice(1) };
check("onze incomplet : pas de feuille", parseMatchSheet([partial, rosters[1]]) === null);

// --- Placement ---------------------------------------------------------------
const place = (formation: string) => placeStarters(parseMatchSheet([espnSide("home", formation, "h"), rosters[1]])!.home);
for (const formation of Object.keys(PLACES)) {
  const placed = place(formation);
  const rows = [...new Set(placed.map((p) => p.y))].sort((a, b) => a - b).slice(1);
  const drawn = rows.map((y) => placed.filter((p) => p.y === y).length).join("-");
  const spots = new Set(placed.map((p) => `${p.x}/${p.y}`));
  // La gauche du joueur est à gauche du terrain, ligne par ligne.
  const sided = placed.every((p) => !/^L|-L$/.test(p.player.place) || p.x < 50) && placed.every((p) => !/^R|-R$/.test(p.player.place) || p.x > 50);
  const backs = placed.filter((p) => p.position === "DEF").every((p) => /^(CD|LB|RB)/.test(p.player.place));
  check(`${formation} : lignes, côtés et défense respectés`, drawn === formation && spots.size === 11 && sided && backs, `${drawn} · ${placed.map((p) => p.role).join(" ")}`);
}
const unknown = placeStarters({ formation: "9-9", starters: sheet.home.starters });
check("schéma illisible : onze joueurs placés quand même", new Set(unknown.map((p) => `${p.x}/${p.y}`)).size === 11);

// --- Onze probable -----------------------------------------------------------
const POSITIONS: PlayerPosition[] = ["GK", "DEF", "DEF", "MID", "DEF", "DEF", "FWD", "MID", "FWD", "MID", "FWD", "GK", "DEF", "MID"];
const squad = POSITIONS.map((position, i) => player(`h${i}`, position, { starts: 14 - i }));
const ids = (side: SheetSide, roster: RosterPlayer[]) => lineupFromLastMatch(side, roster).starters.map((s) => s.player.id);
const lastXi = sheet.home.starters.map((p) => p.id).sort().join();
check("effectif au complet : le dernier onze, tel quel", ids(sheet.home, squad).sort().join() === lastXi);
check("effectif inconnu : le dernier onze, tel quel", ids(sheet.home, []).sort().join() === lastXi);

const keeperNumber = (lineup: MatchLineups["home"]) => lineup.starters[0].player.jersey;
check("numéros : celui de la feuille en officiel, celui du club en probable", keeperNumber(officialLineup(sheet.home, squad)) === 1 && keeperNumber(lineupFromLastMatch(sheet.home, squad)) === 99);

const injured = squad.map((p) => (p.id === "h1" ? { ...p, isInjured: true } : p));
const without = lineupFromLastMatch(sheet.home, injured);
check("blessé : remplacé à son poste par un joueur de sa ligne", without.starters.find((s) => s.role === "RB")?.player.id === "h12");
check("blessé : listé absent, ni titulaire ni remplaçant", without.unavailable?.[0]?.player.id === "h1" && !without.substitutes.some((p) => p.id === "h1" || p.id === "h12"));
check("joueur parti : remplacé aussi", !ids(sheet.home, squad.filter((p) => p.id !== "h1")).includes("h1"));

// Bug d'origine : un ailier droit, plus utilisé, prenait l'aile gauche au titulaire du poste.
const KNOWN = ["Amine Harit", "Igor Paixão"].map((displayName, i) => player(displayName, "FWD", { displayName, starts: 12 - i }));
const wings = buildProbableLineup([...squad.filter((p) => p.position !== "FWD"), ...KNOWN], "4-3-3").starters;
check("repli : Paixão à gauche, Harit à droite", wings.find((s) => s.role === "LW")?.player.id === "Igor Paixão" && wings.find((s) => s.role === "RW")?.player.id === "Amine Harit");

// --- Source et date des absents ------------------------------------------------
check("blessé signalé par ESPN : source et date du relevé", without.unavailable?.[0]?.source === "espn" && !!without.unavailable[0].asOf);
check("déclaré par le staff : daté à l'heure de Paris", absenceSourceLabel({ source: "staff", asOf: "2026-12-29T23:30:00Z" }) === "Déclaré par la rédaction le 30 décembre 2026");
check("ancienne saisie : ni source ni date inventées", absenceSourceLabel({}) === "Source et date non enregistrées");

// --- Notes -------------------------------------------------------------------
const official = officialLineup(sheet.away, []);
const rated = rateablePlayersOf(official);
check("notes : 11 titulaires et le seul entrant", rated.length === 12 && rated.at(-1)?.key === "a12" && !rated.at(-1)?.starter);
check("notes : rien sans composition", rateablePlayersOf(null).length === 0);

// --- Priorité des sources ----------------------------------------------------
const lineups = (home: MatchLineups["home"]): MatchLineups => ({ home, away: official, homeTeam: "H", awayTeam: "A" });
const probable = lineupFromLastMatch(sheet.home, squad);
const edited = { ...probable, formation: "4-4-2", unavailable: [{ player: squad[13], reason: "suspended" as const }] };
const beforeSheet = applyCustomLineup(lineups(probable), { home: edited }).home;
const afterSheet = applyCustomLineup(lineups(officialLineup(sheet.home, squad)), { home: edited }).home;
check("avant la feuille : la correction du staff l'emporte", beforeSheet.origin === "staff" && beforeSheet.formation === "4-4-2");
check("feuille publiée : elle l'emporte, les absents déclarés restent", afterSheet.origin === "official" && afterSheet.formation === "4-2-3-1" && afterSheet.unavailable?.length === 1);

// --- Saisie de la rédaction ----------------------------------------------------
const om = rosterFromSquad([{ id: "uuid-9", name: "Amine Gouiri", jerseyNumber: 9, position: "FWD", positionLabel: "Avant-centre", age: 26 }]);
const names = ["1 Gardien Test", ...Array.from({ length: 9 }, (_, i) => `Titulaire Numéro${i}`), "  amine   GOUIRI ", "", "22. Banc Un", "Banc Deux", "Banc Deux"];
const typed = lineupFromNames(names.join("\n"), "4-2-3-1", om)!;
check("noms saisis : onze titulaires dans l'ordre des postes, puis le banc, sans doublon", typed.starters.length === 11 && typed.starters[0].role === "GK" && typed.starters[10].role === "ST" && typed.substitutes.map((p) => p.displayName).join() === "Banc Un,Banc Deux");
check("numéro lu quand il est donné", typed.starters[0].player.jersey === 1 && typed.substitutes[0].jersey === 22 && typed.substitutes[1].jersey === null);
check("joueur de l'effectif reconnu : même identifiant, même numéro", typed.starters[10].player.id === "uuid-9" && typed.starters[10].player.jersey === 9);
check("identifiants distincts, 64 caractères au plus", new Set([...typed.starters.map((s) => s.player.id), ...typed.substitutes.map((p) => p.id)]).size === 13 && lineupFromNames(names.map((n) => n && `${n} ${"x".repeat(90)}`).join("\n"), "4-3-3", [])!.starters.every((s) => s.player.id.length <= 64));
check("moins de onze noms : refusé", lineupFromNames(names.slice(0, 8).join("\n"), "4-3-3", om) === null);
const blank: MatchLineups = { home: emptyLineup(om), away: emptyLineup(), homeTeam: "Marseille", awayTeam: "A" };
const oneSide = applyCustomLineup(blank, { home: { ...emptyLineup(om), ...typed }, away: emptyLineup() });
check("une seule équipe saisie : l'autre reste vide, sans étiquette", oneSide.home.origin === "staff" && oneSide.away.origin === undefined && !areComplete(oneSide));
check("rien de saisi : aucun onze affirmé", applyCustomLineup(blank, null).home.starters.length === 0);

check("étiquettes", originLabel("official").startsWith("Officiel") && ["staff", "last-match", "squad", undefined].every((o) => originLabel(o as never).startsWith("Probable")));

// --- Corrections du staff ------------------------------------------------------
const absent = probable.starters.find((s) => s.role === "RB")!.player;
const declared = { ...probable, unavailable: [{ player: absent, reason: "injured" as const, source: "staff" as const }] };
const reshaped = withFormation(declared, "4-3-3");
const listed = [...reshaped.starters.map((s) => s.player.id), ...reshaped.substitutes.map((p) => p.id)];
// Bug d'origine : changer de schéma remettait l'absent déclaré dans le onze.
check("nouveau schéma : onze joueurs, sans l'absent déclaré", reshaped.starters.length === 11 && !listed.includes(absent.id));
check("nouveau schéma : l'absent reste déclaré, et connu du club", reshaped.unavailable?.length === 1 && !!reshaped.allSquadPlayers?.some((p) => p.id === absent.id));
check("choix d'un titulaire : l'absent n'est pas proposé", !availablePlayersOf(declared).some((p) => p.id === absent.id) && availablePlayersOf(probable).some((p) => p.id === absent.id));
// Bug d'origine : corriger une équipe signait aussi l'autre du staff, et ouvrait ses notes sur un onze probable.
const untouched: MatchLineups = { home: probable, away: lineupFromLastMatch(sheet.away, []), homeTeam: "H", awayTeam: "A" };
const saved = staffLineups(withStaffLineup(untouched, "home", reshaped));
check("enregistrement : seulement l'équipe corrigée", saved.home?.formation === "4-3-3" && !("away" in saved));
check("relecture : l'autre équipe garde sa source", applyCustomLineup(untouched, saved).home.origin === "staff" && applyCustomLineup(untouched, saved).away.origin === "last-match");

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
