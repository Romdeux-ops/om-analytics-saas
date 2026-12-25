/**
 * Contrôles de la page d'un match : choix de l'état (avant, pendant, après), résultat, classement et
 * forme au coup d'envoi, seuil de votes. Données figées, horloge passée en argument.
 * Usage : `bun run scripts/check-match-page.ts` depuis `frontend/`.
 */
import { findPlayed, toSeasonMatch } from "@/src/lib/data/season-matches";
import { formAtKickoff, standingsAtKickoff } from "@/src/lib/match/at-kickoff";
import { matchMoment } from "@/src/lib/match/phase";
import { resultFor } from "@/src/lib/match/result";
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

check("résultat vu de l'OM, à domicile ou à l'extérieur", resultFor({ home: 0, away: 5 }, "away") === "V" && resultFor({ home: 0, away: 5 }, "home") === "D" && resultFor({ home: 1, away: 1 }, "home") === "N");

// ------------------------------------------------------------------ rapprochement avec la source
const result = (id: string, date: string, home: string, away: string, homeGoals: number, awayGoals: number): SeasonMatch => ({ id, date: new Date(date).toISOString(), home, away, homeGoals, awayGoals });
const lyon = result("football-data:559594", "2026-12-13T19:45Z", "Lyon", "Marseille", 1, 2);
const played = [lyon, result("football-data:559607", "2026-12-06T19:45Z", "Marseille", "Nice", 1, 0)];
const row = (external_id: string | null, home_team_name: string, away_team_name: string, date: string) => ({ external_id, home_team_name, away_team_name, date: new Date(date) });
check("identifiant absent de la source : rien, pas de repli sur une affiche voisine", findPlayed(row("espn:9", "Castanet", "Olympique de Marseille", "2026-12-20T13:45Z"), played) === null);
check("Ligue 1 : par identifiant, même si l'heure diffère", findPlayed(row("football-data:559594", "Olympique Lyonnais", "Olympique de Marseille", "2026-12-13T20:00Z"), played) === lyon);
check("sans identifiant : par affiche, ni le match retour, ni la même affiche à une autre date",
  findPlayed(row(null, "Olympique Lyonnais", "Olympique de Marseille", "2026-12-13T20:00Z"), played) === lyon &&
  findPlayed(row(null, "Olympique de Marseille", "Olympique Lyonnais", "2026-12-13T19:45Z"), played) === null &&
  findPlayed(row(null, "Olympique Lyonnais", "Olympique de Marseille", "2027-12-13T19:45Z"), played) === null);

// ------------------------------------------------------------------ résultats de football-data.org
const synced = { id: 559594, matchday: 14, date: "2026-12-13T19:45:00Z", home: "Lyon", away: "Marseille", played: true, homeScore: 1, awayScore: 2 };
const scores = toSeasonMatch(synced)!;
check("résultat synchronisé : le score, dans le bon sens", scores.id === "football-data:559594" && scores.homeGoals === 1 && scores.awayGoals === 2);
check("match à jouer, ou joué sans score : écarté", toSeasonMatch({ ...synced, played: false }) === null && toSeasonMatch({ ...synced, homeScore: undefined }) === null);
const synthetic = { competition: "europa" as const, date: "2027-01-21T21:00:00+01:00", played: false };
const later = Date.parse("2027-01-22T12:00:00+01:00");
check("Europa League passée sans résultat : plus « à venir » ; la Ligue 1 attend le sien",
  isResultMissing(synthetic, later) && !isResultMissing(synthetic, later - 86_400_000) && !isResultMissing({ ...synthetic, competition: "ligue1" }, later) && !isResultMissing({ ...synthetic, played: true }, later));

// ------------------------------------------------------------------ classement et forme au coup d'envoi
const DAY = 86_400_000;
const START = Date.UTC(2026, 7, 21);
const game = (day: number, home: string, away: string, homeGoals: number, awayGoals: number): SeasonMatch => ({
  id: `${day}-${home}`, date: new Date(START + day * DAY).toISOString(), home, away, homeGoals, awayGoals,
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
const form = formAtKickoff(buildTeamProfile(season, "Marseille", before));
check("forme : la défaite du jour n'y est pas", form.formSequence.join("") === "VV" && form.points === 6);
check("forme : score affiché dans l'ordre domicile – extérieur", form.matches[0].scoreFormatted === "0 - 1" && !form.matches[0].isHome);
check("première journée : aucune forme, aucun rang", formAtKickoff(buildTeamProfile(season, "Marseille", new Date(START))).matches.length === 0 && standingsAtKickoff(buildLeague(season, new Date(START)), today).length === 0);
const long = Array.from({ length: 10 }, (_, i) => game(i * 7, i % 2 ? "Nice" : "Marseille", i % 2 ? "Marseille" : "Nice", 1, 0));
check("forme : cinq matchs au plus", formAtKickoff(buildTeamProfile(long, "Marseille", new Date(START + 365 * DAY))).matches.length === 5);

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
