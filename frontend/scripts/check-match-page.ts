/**
 * Contrôles de la page d'un match : choix de l'état (avant, pendant, après), compte rendu, classement et
 * forme au coup d'envoi, seuil de votes. Données figées, horloge passée en argument.
 * Usage : `bun run scripts/check-match-page.ts` depuis `frontend/`.
 */
import { findPlayed, toSeasonMatch } from "@/src/lib/data/season-matches";
import { formAtKickoff, leaguePhaseOf, standingsAtKickoff } from "@/src/lib/match/at-kickoff";
import { matchMoment } from "@/src/lib/match/phase";
import { buildMatchReport, resultFor } from "@/src/lib/match/report";
import { isResultMissing } from "@/src/lib/match/tracking";
import { RATING_MIN_VOTES } from "@/src/lib/predictions/constants";
import { bestRated, canSeeRatings, motmVerdict } from "@/src/lib/predictions/ratings-summary";
import { buildLeague, buildTeamProfile, type SeasonMatch } from "@/src/lib/preview/season-stats";
import type { StandingRow } from "@/src/lib/types/standing";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------ état du match
const MINUTE = 60_000;
const kickoff = Date.UTC(2026, 11, 13, 19, 45);
const match = { date: new Date(kickoff), postponed: false, time_tbd: false };
const phaseAt = (minutes: number, extra: Partial<typeof match> = {}, hasResult = false) => {
  const { phase, resultPending } = matchMoment({ ...match, ...extra }, hasResult, kickoff + minutes * MINUTE);
  return resultPending ? `${phase}, résultat attendu` : phase;
};
check("une minute avant le coup d'envoi : avant", phaseAt(-1) === "before");
check("au coup d'envoi : pendant", phaseAt(0) === "during");
check("à 1 h 59 sans résultat : pendant", phaseAt(119) === "during");
check("à 2 h sans résultat : toujours pendant, résultat attendu", phaseAt(120) === "during, résultat attendu");
check("trois jours plus tard sans résultat : jamais « après », ni « avant »", phaseAt(3 * 1440) === "during, résultat attendu");
check("dès qu'une source publie le résultat : après", phaseAt(110, {}, true) === "after");
check("reporté sans nouvelle date : avant, même l'ancienne date passée", phaseAt(1440, { postponed: true }) === "before");
// Horaire inconnu : la date en base est midi, une heure de repli.
check("horaire à confirmer : avant tant que la journée n'est pas finie", phaseAt(60, { time_tbd: true }) === "before" && phaseAt(721, { time_tbd: true }) === "during");
check("date sérialisée par le cache : même réponse", matchMoment({ ...match, date: match.date.toISOString() }, false, kickoff).phase === "during");

// ------------------------------------------------------------------ compte rendu, sur des matchs de décembre 2026
type Goal = [side: "home" | "away", clock: string, scorer: string | null, kind?: "penalty" | "own"];
type Team = [name: string, score: number, stats: number[], shootout?: number];

/** Match détaillé, tel qu'un fournisseur de buteurs et de statistiques le remplirait. */
function detailed(id: string, date: string, home: Team, away: Team, goals: Goal[], extraTime = false): SeasonMatch {
  const statsOf = ([, , [possession, shots, shotsOnTarget, corners]]: Team) => ({ possession, shots, shotsOnTarget, corners });
  return {
    id,
    date: new Date(date).toISOString(),
    home: home[0],
    away: away[0],
    homeGoals: home[1],
    awayGoals: away[1],
    goals: goals.map(([side, clock, scorer, kind]) => ({
      side, clock, scorer, minute: parseInt(clock, 10), penalty: kind === "penalty", ownGoal: kind === "own",
    })),
    shootout: home[3] !== undefined && away[3] !== undefined ? { home: home[3], away: away[3] } : null,
    extraTime,
    stats: home[2].length > 0 ? { home: statsOf(home), away: statsOf(away) } : null,
  };
}

const lyon = detailed("football-data:559594", "2026-12-13T19:45Z", ["Lyon", 1, [60.9, 27, 7, 11]], ["Marseille", 2, [39.1, 6, 3, 2]],
  [["away", "18'", "Amine Gouiri"], ["home", "27'", "Zachary Athekame"], ["away", "35'", "Amine Gouiri", "penalty"]]);
const celta = detailed("espn:401915495", "2026-12-10T17:45Z", ["Marseille", 1, [56.5, 13, 5, 3]], ["Celta", 1, [43.5, 9, 5, 3]],
  [["away", "70'", "Hugo Álvarez"], ["home", "74'", "Igor Paixão", "penalty"]]);
const castanet = detailed("espn:401937566", "2026-12-20T13:45Z", ["Castanet", 0, [32.3, 9, 3, 1]], ["Marseille", 5, [67.7, 14, 8, 5]],
  [["away", "21'", "Igor Paixão"], ["away", "31'", "Amine Harit"], ["away", "47'", "Alexi Koum"], ["away", "51'", "Amine Gouiri"], ["away", "57'", "Amine Gouiri"]]);
const nimes = detailed("espn:401937562", "2026-12-18T17:00Z", ["Nîmes", 1, [52, 13, 1, 7], 8], ["Cannes", 1, [48, 10, 4, 4], 7],
  [["home", "1'", "Charif Benhamza"], ["away", "56'", "Raphael Gerbeaud"]]);

const l1 = buildMatchReport({ home: 1, away: 2 }, lyon)!;
check("Ligue 1 : score, doublé regroupé, penalty signalé",
  same(l1.score, { home: 1, away: 2 }) && same(l1.scorers.away, [{ name: "Amine Gouiri", goals: ["18'", "35' (s.p.)"] }]) && l1.missingGoals === 0);
check("Ligue 1 : statistiques de la source", l1.stats?.home.shots === 27 && l1.stats.away.possession === 39.1);
const el = buildMatchReport({ home: 1, away: 1 }, celta)!;
check("Europa League : un but de chaque côté, match nul", el.scorers.home.length === 1 && el.scorers.away.length === 1 && resultFor(el, "home") === "N");
const cup = buildMatchReport(null, castanet)!;
check("Coupe : le compte rendu existe avant la synchro, avec cinq buts", same(cup.score, { home: 0, away: 5 }) && cup.scorers.away.length === 4 && cup.missingGoals === 0 && cup.stats !== null);
check("résultat vu de l'OM, à domicile ou à l'extérieur", resultFor(cup, "away") === "V" && resultFor(cup, "home") === "D" && resultFor(l1, "away") === "V");
const shootout = buildMatchReport(null, nimes)!;
check("tirs au but : à part du score et des buteurs", same(shootout.score, { home: 1, away: 1 }) && same(shootout.shootout, { home: 8, away: 7 }) && shootout.scorers.away[0].goals.length === 1);
check("tirs au but : ils désignent le vainqueur", resultFor(shootout, "home") === "V" && resultFor(shootout, "away") === "D");

check("temps additionnel conservé, csc signalé, buteur inconnu non inventé", same(
  buildMatchReport(null, detailed("1", "2026-12-06T19:45Z", ["Marseille", 3, []], ["Nice", 0, []],
    [["home", "90'+4'", "Pierre-Emile Højbjerg"], ["home", "101'", "Un Niçois", "own"], ["home", "110'", null]], true))!.scorers.home,
  [{ name: "Pierre-Emile Højbjerg", goals: ["90'+4'"] }, { name: "Un Niçois", goals: ["101' (csc)"] }, { name: null, goals: ["110'"] }]));
check("aucune source : pas de compte rendu", buildMatchReport(null, null) === null);
const scoreOnly = buildMatchReport({ home: 2, away: 1 }, null)!;
check("score sans détail : trois buts signalés manquants, aucune statistique", scoreOnly.missingGoals === 3 && scoreOnly.stats === null && scoreOnly.scorers.home.length === 0);
check("un but non détaillé est signalé", buildMatchReport({ home: 2, away: 2 }, lyon)!.missingGoals === 1);
const conflict = buildMatchReport({ home: 1, away: 1 }, lyon)!;
check("sources contradictoires : le score officiel l'emporte, buteurs écartés", same(conflict.score, { home: 1, away: 1 }) && conflict.scorers.away.length === 0 && conflict.missingGoals === 2);

// ------------------------------------------------------------------ rapprochement avec la source
const played = [lyon, celta, castanet, nimes];
const row = (external_id: string | null, home_team_name: string, away_team_name: string, date: string) => ({ external_id, home_team_name, away_team_name, date: new Date(date) });
check("Europe et Coupe : par identifiant", findPlayed(row("espn:401937566", "Castanet", "Olympique de Marseille", "2026-12-20T13:45Z"), played)?.id === "espn:401937566");
check("identifiant absent de la source : rien, pas de repli sur une affiche voisine", findPlayed(row("espn:9", "Castanet", "Olympique de Marseille", "2026-12-20T13:45Z"), played) === null);
check("Ligue 1 : par identifiant, même si l'heure diffère", findPlayed(row("football-data:559594", "Olympique Lyonnais", "Olympique de Marseille", "2026-12-13T20:00Z"), played) === lyon);
check("sans identifiant : par affiche, ni le match retour, ni la même affiche à une autre date",
  findPlayed(row(null, "Olympique Lyonnais", "Olympique de Marseille", "2026-12-13T20:00Z"), played) === lyon &&
  findPlayed(row(null, "Olympique de Marseille", "Olympique Lyonnais", "2026-12-13T19:45Z"), played) === null &&
  findPlayed(row(null, "Olympique Lyonnais", "Olympique de Marseille", "2027-12-13T19:45Z"), played) === null);

// ------------------------------------------------------------------ résultats de football-data.org
const synced = { id: 559594, matchday: 14, date: "2026-12-13T19:45:00Z", home: "Lyon", away: "Marseille", played: true, homeScore: 1, awayScore: 2 };
const scores = toSeasonMatch(synced)!;
check("résultat synchronisé : le score, sans buteur ni statistique inventés", scores.id === "football-data:559594" && scores.awayGoals === 2 && scores.goals.length === 0 && scores.stats === null);
check("match à jouer, ou joué sans score : écarté", toSeasonMatch({ ...synced, played: false }) === null && toSeasonMatch({ ...synced, homeScore: undefined }) === null);
const synthetic = { competition: "europa" as const, date: "2027-01-21T21:00:00+01:00", played: false };
const later = Date.parse("2027-01-22T12:00:00+01:00");
check("Europa League passée sans résultat : plus « à venir » ; la Ligue 1 attend le sien",
  isResultMissing(synthetic, later) && !isResultMissing(synthetic, later - 86_400_000) && !isResultMissing({ ...synthetic, competition: "ligue1" }, later) && !isResultMissing({ ...synthetic, played: true }, later));

// ------------------------------------------------------------------ classement et forme au coup d'envoi
const DAY = 86_400_000;
const START = Date.UTC(2026, 7, 21);
const game = (day: number, home: string, away: string, homeGoals: number, awayGoals: number): SeasonMatch => ({
  id: `${day}-${home}`, date: new Date(START + day * DAY).toISOString(), home, away, homeGoals, awayGoals, goals: [], shootout: null, extraTime: false, stats: null,
});
const season = [
  game(0, "Marseille", "Lyon", 2, 0), game(0, "Nice", "Lille", 1, 1),
  game(7, "Lille", "Marseille", 0, 1), game(7, "Lyon", "Nice", 3, 0),
  game(14, "Marseille", "Nice", 0, 4), game(14, "Lyon", "Lille", 5, 0),
];
const before = new Date(START + 14 * DAY);
const today = [1, 2, 3, 4].map((rank) => ({ rank, zone: rank === 1 ? "champions-league" : rank === 4 ? "relegation" : undefined })) as StandingRow[];
const table = standingsAtKickoff(buildLeague(season, before), today);
const om = table.find((r) => r.isOm)!;
check("classement : l'OM est premier avant la 3e journée, sans le match du jour ni les simultanés", om.rank === 1 && om.points === 6 && om.played === 2 && table.every((r) => r.played === 2));
check("classement : la zone suit le rang", om.zone === "champions-league" && table.at(-1)?.zone === "relegation");
check("classement : bilan complet, pas seulement les points", om.won === 2 && om.goalsFor === 3 && om.goalsAgainst === 0);
const form = formAtKickoff(buildTeamProfile(season, "Marseille", before), "ligue1");
check("forme : la défaite du jour n'y est pas", form.formSequence.join("") === "VV" && form.points === 6);
check("forme : score affiché dans l'ordre domicile – extérieur", form.matches[0].scoreFormatted === "0 - 1" && !form.matches[0].isHome);
check("première journée : aucune forme, aucun rang", formAtKickoff(buildTeamProfile(season, "Marseille", new Date(START)), "ligue1").matches.length === 0 && standingsAtKickoff(buildLeague(season, new Date(START)), today).length === 0);
const long = Array.from({ length: 10 }, (_, i) => game(i * 7, i % 2 ? "Celta" : "Marseille", i % 2 ? "Marseille" : "Celta", 1, 0));
const profile = buildTeamProfile(long, "Marseille", new Date(START + 365 * DAY));
check("forme : cinq matchs en championnat, tous en Europa League", formAtKickoff(profile, "ligue1").matches.length === 5 && formAtKickoff(profile, "europa").matches.length === 10);
check("Europa League : les tours à élimination directe ne comptent pas au classement", leaguePhaseOf([...long].reverse()).map((m) => m.date).join() === long.slice(0, 8).map((m) => m.date).join());

// ------------------------------------------------------------------ notes des fans
const rating = (name: string, average: number, votes: number) => ({ key: name, name, average, votes });
check("moyenne : cachée sous le seuil, même la plus haute", same(
  bestRated([rating("A", 9.8, RATING_MIN_VOTES - 1), rating("B", 6, RATING_MIN_VOTES), rating("C", 7, 12)]).map((r) => r.name), ["C", "B"]));
const vote = (name: string, votes: number) => ({ key: name, name, votes });
check("joueur du match : personne sous le seuil", motmVerdict([vote("A", RATING_MIN_VOTES - 1)]).winners.length === 0 && motmVerdict([]).winners.length === 0);
check("joueur du match : le plus de voix, ou les ex æquo", same(motmVerdict([vote("A", 4), vote("B", 1)]).winners.map((w) => w.name), ["A"]) && motmVerdict([vote("A", 3), vote("B", 3), vote("C", 1)]).winners.length === 2);
check("moyennes visibles : après son vote ou à la clôture, pas avant",
  !canSeeRatings({ window: "open", mine: {} }) && canSeeRatings({ window: "open", mine: { a: 6 } }) && canSeeRatings({ window: "closed", mine: {} }) && !canSeeRatings({ window: "upcoming", mine: {} }));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
