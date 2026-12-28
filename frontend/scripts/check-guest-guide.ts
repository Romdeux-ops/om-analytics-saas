/**
 * Contrôles du bloc « À toi de jouer » de la Une : actions proposées selon le prochain match, phrase sur le modèle,
 * masquage une fois connecté. Données figées, horloge passée en argument ; les vraies requêtes tournent sur PGlite.
 * Usage : `bun run scripts/check-guest-guide.ts` depuis `frontend/`.
 */
import { getMatchesKickingOffBetween, getUpcomingMatches } from "@om/db";
import { createSupabaseTestDb } from "@om/db/testing";
import { REFERENCE_PARAMS } from "@om/match-model/reference-params";
import { SESSION_COOKIE } from "@/src/lib/auth/session-hint";
import { matchesAhead } from "@/src/lib/match/phase";
import { guideActions, modelSentence, POSTER_DASH, type GuideMatch } from "@/src/lib/home/guest-guide";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// ------------------------------------------------------------------ actions
const OM = "Olympique de Marseille";
const HOUR = 3_600_000;
const kickoff = Date.UTC(2027, 0, 2, 19, 45);
const match = (id: number, home: string, away: string, days = 0, extra: Partial<GuideMatch> = {}): GuideMatch => ({
  id, competition: "ligue1", home_team_name: home, away_team_name: away, date: new Date(kickoff + days * 24 * HOUR), postponed: false, ...extra,
});
const brest = match(1, "Stade Brestois", OM);
const lille = match(2, OM, "LOSC Lille", 14);
const cup = match(3, "US Exemple", OM, -3, { competition: "coupe" });
const celtic = match(4, "Celtic FC", OM, -2, { competition: "europa" });

function expectActions(label: string, args: Parameters<typeof guideActions>, expected: string[]) {
  const got = guideActions(...args).map((a) => `${a.label.replace(POSTER_DASH, "–")} > ${a.href}`);
  check(label, JSON.stringify(got) === JSON.stringify(expected), got.join(" | ") || "aucune action");
}

const before = kickoff - 100 * HOUR;
expectActions("Ligue 1 : pronostiquer et simuler le même match", [brest, [brest, lille], before], [
  "Pronostique Brest–OM > /pronostics",
  "Simule le match > /simulation/1?tab=simulation",
]);
expectActions("Coupe : le prono porte sur la Coupe, la simulation nomme le match suivant", [cup, [brest, lille], before], [
  "Pronostique US Exemple–OM > /pronostics",
  "Simule Brest–OM > /simulation/1?tab=simulation",
]);
expectActions("Coupe sans autre match au calendrier : prono seul", [cup, [], before], ["Pronostique US Exemple–OM > /pronostics"]);
expectActions("aucun prochain match : aucune action", [null, [], before], []);
expectActions("match commencé, listes pas encore rafraîchies : plus de prono, on simule le suivant", [brest, [brest, lille], kickoff], [
  "Simule OM–Lille > /simulation/2?tab=simulation",
]);
expectActions("match commencé, listes à jour : les deux actions passent au suivant", [lille, [brest, lille], kickoff + HOUR], [
  "Pronostique OM–Lille > /pronostics",
  "Simule le match > /simulation/2?tab=simulation",
]);
expectActions("une minute avant le coup d'envoi : encore ouvert", [brest, [brest], kickoff - 60_000], [
  "Pronostique Brest–OM > /pronostics",
  "Simule le match > /simulation/1?tab=simulation",
]);
expectActions("dates sérialisées par le cache : même réponse", [brest, JSON.parse(JSON.stringify([brest, lille])), kickoff], [
  "Simule OM–Lille > /simulation/2?tab=simulation",
]);

const postponed = { ...brest, postponed: true };
expectActions("match reporté, listes pas encore rafraîchies : jamais proposé", [postponed, [postponed, lille], before], [
  "Simule OM–Lille > /simulation/2?tab=simulation",
]);

// Mêmes requêtes que la Une, sur les vraies migrations : un report, une Coupe, puis un match à l'horaire non confirmé.
const pg = await createSupabaseTestDb();
await pg.exec(`
  INSERT INTO clubs (name) VALUES ('Olympique de Marseille'), ('LOSC Lille'), ('US Exemple'), ('Stade Brestois');
  INSERT INTO matches (id, home_team_id, away_team_id, date, competition, postponed, time_tbd)
  SELECT v.id, h.id, a.id, v.date::timestamptz, v.competition, v.postponed, v.tbd
  FROM (VALUES
    (9001, 'Olympique de Marseille', 'LOSC Lille', '2026-12-30T20:00Z', 'ligue1', true, false),
    (9002, 'US Exemple', 'Olympique de Marseille', '2026-12-31T20:00Z', 'coupe', false, false),
    (9003, 'Stade Brestois', 'Olympique de Marseille', '2027-01-02T11:00Z', 'ligue1', false, true)
  ) AS v(id, home, away, date, competition, postponed, tbd)
  JOIN clubs h ON h.name = v.home JOIN clubs a ON a.name = v.away;
`);
const fromDb = async (iso: string): Promise<Parameters<typeof guideActions>> => {
  const now = new Date(iso);
  const ahead = await getMatchesKickingOffBetween(pg.db, now, new Date(now.getTime() + 180 * 24 * HOUR));
  return [ahead.at(-1) ?? null, await getUpcomingMatches(pg.db, 6), now.getTime()];
};
expectActions("base : le report est sauté, la Coupe se pronostique mais ne se simule pas", await fromDb("2026-12-29T12:00Z"), [
  "Pronostique US Exemple–OM > /pronostics",
  "Simule Brest–OM > /simulation/9003?tab=simulation",
]);
expectActions("base : horaire non confirmé, les deux actions restent ouvertes", await fromDb("2027-01-01T12:00Z"), [
  "Pronostique Brest–OM > /pronostics",
  "Simule le match > /simulation/9003?tab=simulation",
]);
expectActions("base : plus rien au calendrier que le match reporté", await fromDb("2027-01-03T12:00Z"), []);

// --- Même match que le panneau « Simulation » --------------------------------------------------------------
// Bug d'origine : pendant un match, le panneau l'annonçait « seul match ouvert » alors que le bloc passait au suivant.
for (const [label, list, now, open] of [
  ["avant le match", [brest, lille], before, 1],
  ["pendant le match", [brest, lille], kickoff + HOUR, 2],
  ["match reporté", [postponed, lille], before, 2],
  ["dernier match de la saison en cours", [brest], kickoff + HOUR, undefined],
] as const) {
  const featured = matchesAhead(list, now)[0]?.id;
  const link = guideActions(null, list, now)[0]?.href;
  check(`${label} : le panneau et le bloc ouvrent le même match`, featured === open && link === (open && `/simulation/${open}?tab=simulation`), link ?? "aucun");
}

const notes = (m: GuideMatch) => guideActions(m, [m], before).map((a) => a.note);
check("Ligue 1 : la simulation ne dit rien des probabilités", notes(brest)[1] === "Minute par minute, sans compte");
check("Europa League : la simulation annonce l'absence de probabilités", notes(celtic)[1] === "Minute par minute, sans compte ni probabilités");
check("le prono annonce qu'il faut un compte", notes(brest)[0].includes("compte"));

// ------------------------------------------------------------------ phrase sur le modèle
const sentence = modelSentence(REFERENCE_PARAMS.backtest);
check(
  "le chiffre est celui du backtest livré avec le modèle",
  sentence.startsWith("Les probabilités viennent d'un modèle statistique testé sur 918 matchs de Ligue\u00a01 (2023-24 à 2025-26)."),
  sentence,
);
check("sans backtest : aucun chiffre", !/\d{2}/.test(modelSentence(null)), modelSentence(null));

// ------------------------------------------------------------------ indice de session
check("cookie de session reconnu, entier ou découpé", ["sb-127-auth-token=base64-x", "a=1; sb-abc-auth-token.0=x; b=2"].every((c) => SESSION_COOKIE.test(c)));
check(
  "visiteur : ni cookie absent, ni cookie vidé, ni inscription en cours ne comptent",
  ["", "om_guest=1", "sb-127-auth-token=", "sb-127-auth-token=; a=1", "sb-127-auth-token-code-verifier=x"].every((c) => !SESSION_COOKIE.test(c)),
);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
