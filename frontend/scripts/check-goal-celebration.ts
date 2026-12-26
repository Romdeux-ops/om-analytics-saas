/**
 * Contrôles de l'animation de but du simulateur : quand elle se déclenche et ce qu'elle affiche.
 * Usage : `bun run scripts/check-goal-celebration.ts` depuis `frontend/`.
 */
import { REFERENCE_PARAMS } from "@om/match-model/reference-params";
import { buildSimTeam, runSimulation, type SimEvent, type SimPlayer, type SimulatedMatch } from "@/src/lib/simulation";
import { celebrationOf, goalToCelebrate, posterName } from "@/src/lib/simulation/celebration";
import { buildModelInput } from "@/src/lib/simulation/model-input";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}
const equal = (label: string, got: unknown, expected: unknown) =>
  check(label, JSON.stringify(got) === JSON.stringify(expected), JSON.stringify(got));

const player = (id: string, name: string, shortName: string, jersey: number | null): SimPlayer => ({
  id, name, shortName, jersey, position: "FWD", seasonGoals: 0, seasonAssists: 0,
});
const omSquad = [
  player("g", "Amine Gouiri", "A. Gouiri", 9),
  player("e", "CJ Egan-Riley", "C. Egan-Riley", null),
  player("x", "", "", null),
];
const rivals = [player("r", "Rival Exemple", "R. Exemple", 7)];

const event = (id: string, type: SimEvent["type"], t: number, team: SimEvent["team"], extra: Partial<SimEvent> = {}): SimEvent => ({
  id, type, t, team, minute: Math.floor(t) + 1, period: t < 46 ? 1 : 2, importance: 2, text: "", ...extra,
});

/** Match minimal : seuls les événements et les effectifs comptent ici. */
function matchWith(events: SimEvent[], home = "Marseille", away = "Toulouse"): SimulatedMatch {
  const team = (name: string) => ({ ...buildSimTeam(name), starters: name === "Marseille" ? omSquad : rivals });
  return {
    engineId: "test", seed: 1, events, input: { home: team(home), away: team(away) },
    addedTime: { first: 1, second: 4 }, halfTimeAt: 46, duration: 95, frames: [],
  };
}

// ------------------------------------------------------------------ déclenchement
const g1 = event("g1", "goal", 10, "home", { playerId: "g" });
const rival = event("a1", "goal", 20, "away", { playerId: "r" });
const g2 = event("g2", "goal", 30, "home", { playerId: "g" });
const g3 = event("g3", "goal", 60, "home", { playerId: "g" });
const red = event("r1", "red", 70, "home", { playerId: "e" });
const match = matchWith([g1, rival, g2, g3, red]);
const at = (e: SimEvent | undefined, t: number, speed: number, playedFrom = 0, m = match) => goalToCelebrate(m, e, { t, speed, playedFrom })?.id ?? null;

equal("but de l'OM atteint à ×1", at(g1, 10.05, 1), "g1");
equal("but de l'OM atteint à ×2", at(g1, 10.1, 2), "g1");
equal("rien à ×4", at(g1, 10.1, 4), null);
equal("rien à ×10", at(g1, 10.1, 10), null);
equal("rien pour l'adversaire", at(rival, 20.05, 1), null);
equal("rien pour un carton rouge", at(red, 70.05, 1), null);
equal("rien sans événement", at(undefined, 12, 1), null);
equal("rien après un saut juste derrière le but", at(g1, 10.1, 1, 10.05), null);
equal("rien si le saut tombe pile sur le but", at(g1, 10, 1, 10), null);
equal("retour en arrière : le but est revu, donc célébré", at(g1, 10.05, 1, 8), "g1");
equal("rien pour un but passé (retour de ×10 à ×1)", at(g1, 11.2, 1), null);
equal("OM à l'extérieur : célébré", at(rival, 20.05, 1, 0, matchWith([rival], "Toulouse", "Marseille")), "a1");
equal("match sans l'OM : rien", at(g1, 10.05, 1, 0, matchWith([g1], "Lyon", "Toulouse")), null);

// ------------------------------------------------------------------ contenu
const show = (m: SimulatedMatch, e: SimEvent, t = e.t) => {
  const c = celebrationOf(m, e, t);
  return [c.kicker, c.headline, c.jersey, c.detail, c.refused];
};
equal("premier but", show(match, g1), ["But !", "Gouiri", 9, "11e · OM 1–0", false]);
equal("doublé, score du moment", show(match, g2), ["Doublé", "Gouiri", 9, "31e · OM 2–1", false]);
equal("triplé", show(match, g3), ["Triplé", "Gouiri", 9, "61e · OM 3–1", false]);
equal("annonce du doublé", celebrationOf(match, g2, 30).announcement, "But de Gouiri, doublé, 31e minute. OM 2, Toulouse 1.");

const early = event("m1", "goal", 0.5, "home", { playerId: "g" });
equal("première minute", show(matchWith([early]), early)[3], "1re · OM 1–0");

const late = event("l1", "goal", 93, "home", { playerId: "g", minute: 90, addedTime: 3 });
equal("après la 90e", show(matchWith([late]), late), ["But ! · temps additionnel", "Gouiri", 9, "90e+3 · OM 1–0", false]);
const beforeBreak = event("l2", "goal", 45.5, "home", { playerId: "g", minute: 45, addedTime: 1 });
equal("45e+1 : pas de mention spéciale", show(matchWith([beforeBreak]), beforeBreak), ["But !", "Gouiri", 9, "45e+1 · OM 1–0", false]);

const awayGoal = event("w1", "goal", 50, "away", { playerId: "g" });
equal("OM à l'extérieur : son score en premier", show(matchWith([event("h", "goal", 5, "home", { playerId: "r" }), event("h2", "goal", 6, "home", { playerId: "r" }), awayGoal], "Toulouse", "Marseille"), awayGoal)[3], "51e · OM 1–2");

// Buteur
const by = (playerId?: string) => event("b", "goal", 10, "home", { playerId });
equal("sans numéro", show(matchWith([by("e")]), by("e")).slice(1, 3), ["Egan-Riley", null]);
for (const [label, id] of [["sans nom", "x"], ["buteur inconnu", undefined], ["contre son camp (joueur adverse)", "r"]] as const) {
  const goal = by(id);
  const c = celebrationOf(matchWith([goal]), goal, 10);
  equal(`${label} : « OM », sans numéro`, [c.headline, c.jersey, c.kicker, c.announcement], ["OM", null, "But !", "But de l'OM, 11e minute. OM 1, Toulouse 0."]);
}
equal("noms d'affiche", [
  posterName({ shortName: "P. Højbjerg", name: "Pierre-Emile Højbjerg" }),
  posterName({ shortName: "J.-P. Exemple", name: "Jean-Paul Exemple" }),
  posterName({ shortName: "CJ Egan-Riley", name: "CJ Egan-Riley" }),
  posterName({ shortName: "", name: "Robin van Exemple" }),
  posterName({ shortName: "Vitinha", name: "Vitinha" }),
  posterName({ shortName: "", name: "" }),
], ["Højbjerg", "Exemple", "Egan-Riley", "van Exemple", "Vitinha", null]);

// ------------------------------------------------------------------ VAR et buts rapprochés
const refusedGoal = event("v1", "goal", 40, "home", { playerId: "g" });
const overturn = event("v2", "var", 40.5, "home", { playerId: "g", varTargetId: "v1", varOverturned: true });
const after = event("v3", "goal", 55, "home", { playerId: "g" });
const withVar = matchWith([g1, refusedGoal, overturn, after]);
equal("avant la VAR : rien ne trahit l'annulation", show(withVar, refusedGoal, 40.1), ["Doublé", "Gouiri", 9, "41e · OM 2–0", false]);
equal("après la VAR : refusé, score rétabli", show(withVar, refusedGoal, 40.5), ["VAR", "Gouiri", 9, "41e · OM 1–0", true]);
equal("annonce du refus", celebrationOf(withVar, refusedGoal, 40.5).announcement, "But de Gouiri refusé par la VAR, 41e minute. OM 1, Toulouse 0.");
equal("but refusé absent du compte suivant", show(withVar, after), ["Doublé", "Gouiri", 9, "56e · OM 2–0", false]);
equal("image en retard : la VAR ramène à son but", at(overturn, 40.6, 2, 0, withVar), "v1");
equal("VAR seule après un saut : rien", at(overturn, 40.6, 2, 40.2, withVar), null);

const n1 = event("n1", "goal", 25, "home", { playerId: "g" });
const n2 = event("n2", "goal", 25.3, "home", { playerId: "e" });
const near = matchWith([n1, n2]);
equal("deux buts rapprochés : chacun son tifo", [at(n1, 25.05, 2, 0, near), at(n2, 25.35, 2, 0, near)], ["n1", "n2"]);
equal("deux buts rapprochés : chacun son score", [show(near, n1)[3], show(near, n2)[3]], ["26e · OM 1–0", "26e · OM 2–0"]);

// ------------------------------------------------------------------ vrai moteur
const lineupOf = (prefix: string) =>
  Array.from({ length: 16 }, (_, i) => ({ ...player(`${prefix}${i}`, `${prefix} ${i}`, `${prefix} ${i}`, i + 1), position: i ? ("MID" as const) : ("GK" as const) }));
const teamOf = (name: string, prefix: string) => ({ ...buildSimTeam(name), starters: lineupOf(prefix).slice(0, 11), bench: lineupOf(prefix).slice(11) });
const input = { home: teamOf("Marseille", "OM"), away: teamOf("Toulouse", "TFC"), model: buildModelInput(REFERENCE_PARAMS, "Marseille", "Toulouse") };
let seen = 0;
let refusals = 0;
let ownGoals = 0;
let wrongScore = 0;
for (let seed = 1; seed <= 300; seed++) {
  const sim = runSimulation(input, seed);
  const score = { home: 0, away: 0 };
  for (const e of sim.events) {
    if (e.type === "var" && e.varOverturned && e.team) score[e.team] -= 1;
    if (e.type !== "goal" || !e.team) continue;
    score[e.team] += 1;
    if (!e.playerId?.startsWith(e.team === "home" ? "OM" : "TFC")) ownGoals += 1;
    if (e.team !== "home") continue;
    seen += 1;
    const c = celebrationOf(sim, e, e.t);
    if (!c.detail.endsWith(`OM ${score.home}–${score.away}`) || c.refused) wrongScore += 1;
    const end = celebrationOf(sim, e, sim.duration);
    if (end.refused) refusals += 1;
  }
}
check("moteur réel : score affiché juste à chaque but de l'OM", seen > 0 && wrongScore === 0, `${seen} buts, dont ${refusals} refusés`);
check("moteur réel : aucun but contre son camp produit", ownGoals === 0);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
