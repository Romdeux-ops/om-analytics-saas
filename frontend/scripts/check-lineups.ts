/**
 * Contrôles de la saisie des compositions par la rédaction, sur des données figées.
 * Usage : `bun scripts/check-lineups.ts` depuis `frontend/`.
 */
import { buildLineup, FORMATION_SLOTS } from "@/src/lib/data/lineup";
import { applyCustomLineup } from "@/src/lib/data/match-lineups";
import { availablePlayersOf, staffLineups, withFormation, withStaffLineup } from "@/src/lib/lineup/edit";
import { absenceSourceLabel } from "@/src/lib/lineup/origin";
import { areComplete, emptyLineup, lineupFromNames, namesOf, rosterFromSquad } from "@/src/lib/lineup/typed";
import { rateablePlayersOf } from "@/src/lib/predictions/rateable";
import type { Formation, MatchLineups, PlayerPosition, ProbableLineup } from "@/src/lib/types/lineup";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const SQUAD: [name: string, position: PlayerPosition, label: string][] = [
  ["Jeffrey de Lange", "GK", "Gardien de but"], ["Emerson Palmieri", "DEF", "Arrière gauche"], ["Nayef Aguerd", "DEF", "Défenseur central"],
  ["Derek Cornelius", "DEF", "Défenseur central"], ["Timothy Weah", "DEF", "Arrière droit"], ["Pierre-Emile Højbjerg", "MID", "Milieu défensif"],
  ["Himad Abdelli", "MID", "Milieu central"], ["Angel Gomes", "MID", "Milieu offensif"], ["Amine Harit", "FWD", "Ailier droit"],
  ["Igor Paixão", "FWD", "Ailier gauche"], ["Amine Gouiri", "FWD", "Avant-centre"], ["Neal Maupay", "FWD", "Avant-centre"],
  ["Théo Vermot", "GK", "Gardien de but"], ["Bamo Meïté", "DEF", "Défenseur central"],
];
const om = rosterFromSquad(SQUAD.map(([name, position, positionLabel], i) => ({ id: `om${i}`, name, position, positionLabel, jerseyNumber: i + 1, age: 25 })));
const omLineup = emptyLineup(om);
const type = (text: string, lineup: ProbableLineup) => {
  const typed = lineupFromNames(text, lineup);
  if (!typed.ok) throw new Error(typed.error);
  return typed;
};
const refusal = (text: string, lineup: ProbableLineup) => {
  const typed = lineupFromNames(text, lineup);
  return typed.ok ? null : typed.error;
};
const starterIds = (lineup: ProbableLineup) => lineup.starters.map((s) => s.player.id);

// --- Saisie de l'OM --------------------------------------------------------------
const OM_XI = "de lange, Emerson Palmieri, Aguerd, Cornelius, Weah, Hojbjerg, P. Abdelli, Gomes, Paixao, Gouiri, Harit";
const typedOm = type(`${OM_XI}, Vermot, Maupay`, omLineup);
check("noms de famille sans accents : les onze de l'effectif reconnus", typedOm.unknown.length === 0 && starterIds(typedOm.lineup).join() === "om0,om1,om2,om3,om4,om5,om6,om7,om9,om10,om8", typedOm.unknown.join());
check("banc : ce qui suit le onzième", typedOm.lineup.substitutes.map((p) => p.id).join() === "om12,om11");
check("numéro et poste de l'effectif conservés", typedOm.lineup.starters[9].player.jersey === 11 && typedOm.lineup.substitutes[0].position === "GK");
check("numéro saisi : il l'emporte", type(OM_XI.replace("Weah", "22 Weah"), omLineup).lineup.starters[4].player.jersey === 22);
check("faute de frappe : signalée", type(OM_XI.replace("Weah", "Weha"), omLineup).unknown.join() === "Weha");
const press = "1. De Lange – 2. Emerson Palmieri, 3. Aguerd (cap.), Cornelius, Weah – Højbjerg, Abdelli, Gomes – Paixão, Gouiri, Harit";
check("format de presse : tirets, points et parenthèses", starterIds(type(press, omLineup).lineup).join() === starterIds(typedOm.lineup).join());
check("ressaisie du texte proposé : même composition", JSON.stringify(type(namesOf(typedOm.lineup), typedOm.lineup).lineup) === JSON.stringify(typedOm.lineup));
check("moins de onze noms : refusé, avec le compte", refusal("Weah, Weah, Gouiri", omLineup) === "Il faut onze noms différents : 2 reconnus.");
const absentWeah: ProbableLineup = { ...omLineup, unavailable: [{ player: om[4], reason: "injured", source: "staff" }] };
check("absent déclaré : refusé dans la saisie", refusal(OM_XI, absentWeah)?.startsWith("Timothy Weah est déclaré absent") === true);

// --- Saisie d'un adversaire ------------------------------------------------------
const brest = ["40 Coudert", ...Array.from({ length: 10 }, (_, i) => `Brestois Numéro${i}`), "Remplaçant Gardien", "Remplaçant Champ"].join("\n");
const typedBrest = type(brest, emptyLineup());
check("adversaire : onze placés dans l'ordre du schéma, rien à signaler", typedBrest.unknown.length === 0 && typedBrest.lineup.starters.map((s) => s.role).join() === FORMATION_SLOTS["4-3-3"].map((s) => s.role).join());
check("adversaire : poste déduit de la place, premier remplaçant gardien", typedBrest.lineup.starters[1].player.position === "DEF" && typedBrest.lineup.substitutes.map((p) => p.position).join() === "GK,MID");
const swapped = type(namesOf(typedBrest.lineup).replace("Brestois Numéro0", "Remplaçant Champ"), typedBrest.lineup).lineup;
check("adversaire : le poste suit la nouvelle place, le nom retiré disparaît", swapped.starters[1].player.position === "DEF" && !namesOf(swapped).includes("Numéro0"));
const longIds = type(brest.split("\n").map((n) => `${n} ${"x".repeat(90)}`).join("\n"), emptyLineup()).lineup;
check("identifiants : 64 caractères au plus", starterIds(longIds).every((id) => id.length <= 64));

// --- Schémas -----------------------------------------------------------------------
const formations = Object.keys(FORMATION_SLOTS) as Formation[];
check("proposition depuis l'effectif : chacun à son poste", buildLineup(om, "4-3-3").starters.map((s) => `${s.role} ${s.player.displayName.split(" ").at(-1)}`).join() ===
  "GK Lange,LB Palmieri,CB Aguerd,CB Cornelius,RB Weah,CM Abdelli,CDM Højbjerg,CM Gomes,LW Paixão,ST Gouiri,RW Harit", buildLineup(om, "4-3-3").starters.map((s) => `${s.role} ${s.player.displayName}`).join());
check("changer de schéma garde les onze saisis et le banc", formations.every((f) => {
  const next = withFormation(typedBrest.lineup, f);
  return next.formation === f && starterIds(next).sort().join() === starterIds(typedBrest.lineup).sort().join() && next.starters[0].player.position === "GK" &&
    JSON.stringify(next.substitutes) === JSON.stringify(typedBrest.lineup.substitutes);
}));
const wide = withFormation(typedOm.lineup, "3-5-2");
check("changer de schéma garde le côté", wide.starters.find((s) => s.role === "LWB")?.player.id === "om1" && wide.starters.find((s) => s.role === "RWB")?.player.id === "om4");
// Bug d'origine : changer de schéma remettait l'absent déclaré dans le onze.
const reshaped = withFormation({ ...typedOm.lineup, unavailable: absentWeah.unavailable }, "4-4-2");
check("nouveau schéma : onze joueurs, sans l'absent déclaré", reshaped.starters.length === 11 && !starterIds(reshaped).includes("om4") && !reshaped.substitutes.some((p) => p.id === "om4"));
check("nouveau schéma : l'absent reste déclaré, et connu du club", reshaped.unavailable?.length === 1 && !!reshaped.allSquadPlayers?.some((p) => p.id === "om4"));
check("choix d'un titulaire : l'absent n'est pas proposé", !availablePlayersOf(absentWeah).some((p) => p.id === "om4") && availablePlayersOf(omLineup).some((p) => p.id === "om4"));

// --- Enregistrement ----------------------------------------------------------------
const blank: MatchLineups = { home: emptyLineup(), away: omLineup, homeTeam: "Brest", awayTeam: "Marseille" };
check("rien de saisi : aucun onze affirmé", applyCustomLineup(blank, null).away.starters.length === 0 && Object.keys(staffLineups(blank)).length === 0);
// Bug d'origine : corriger une équipe signait aussi l'autre du staff.
const saved = staffLineups(withStaffLineup(blank, "away", typedOm.lineup));
check("enregistrement : seulement l'équipe saisie", saved.away?.starters.length === 11 && !("home" in saved));
check("schéma choisi sans aucun nom : rien à enregistrer", Object.keys(staffLineups(withStaffLineup(blank, "home", withFormation(emptyLineup(), "4-4-2")))).length === 0);
const reread = applyCustomLineup(blank, JSON.parse(JSON.stringify(saved)));
check("relecture : l'OM saisi, l'adversaire vide, simulateur sans noms", reread.away.origin === "staff" && reread.home.starters.length === 0 && !areComplete(reread));
check("les deux équipes saisies : le simulateur a ses noms", areComplete(applyCustomLineup(blank, { ...saved, home: typedBrest.lineup })));

// --- Notes et absents ----------------------------------------------------------------
const rated = rateablePlayersOf(typedOm.lineup);
check("notes : les onze titulaires puis le banc, par identifiant d'effectif", rated.length === 13 && rated.filter((p) => p.starter).length === 11 && rated[0].key === "om0");
check("notes : rien sans composition", rateablePlayersOf(null).length === 0 && rateablePlayersOf(omLineup).length === 0);
check("déclaré par le staff : daté à l'heure de Paris", absenceSourceLabel({ source: "staff", asOf: "2026-12-29T23:30:00Z" }) === "Déclaré par la rédaction le 30 décembre 2026");
check("ancienne saisie : ni source ni date inventées", absenceSourceLabel({}) === "Source et date non enregistrées");

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
