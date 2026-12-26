import { pointAdjustmentsAt } from "@om/db/point-adjustments";
import type { MatchView } from "@om/db";
import type { SheetAbsence } from "@om/db/match-sheet";
import { currentSeasonYear } from "@om/db/season";
import { getOmFixtures } from "@/src/lib/data/calendar";
import { getCompetition, getLigue1Standings, getEuropaStandings } from "@/src/lib/data/competitions";
import { getMatchForm, type TeamFormData } from "@/src/lib/data/team-form";
import { getMatchLineups, type LastMatch } from "@/src/lib/data/match-lineups";
import { ESPN_LEAGUES } from "@/src/lib/data/match-sheets";
import { getSheetAbsences } from "@/src/lib/data/sheet-absences";
import type { CoachProfile } from "@/src/lib/data/coaches";
import { getMatchPress, readOverrides, readTimeOf, type MatchEditorialPreview } from "@/src/lib/data/match-preview";
import { getPlayedMatch, getSeasonMatches, getUsualFormation } from "@/src/lib/data/season-matches";
import { getLigue1HeadToHead } from "@/src/lib/data/head-to-head";
import { composePreview, styleOf, type TeamSheet } from "@/src/lib/preview/compose";
import { buildLeague, buildTeamProfile, type SeasonMatch } from "@/src/lib/preview/season-stats";
import { formAtKickoff, leaguePhaseOf, standingsAtKickoff } from "@/src/lib/match/at-kickoff";
import { matchMoment, type MatchMoment } from "@/src/lib/match/phase";
import { buildMatchReport, type MatchReport } from "@/src/lib/match/report";
import { hasKickedOff } from "@/src/lib/predictions/window";
import { getUpcomingMatches } from "@/src/lib/data/matches";
import { ordinal, withDe } from "@/src/lib/preview/names";
import { stageLabel } from "@/src/lib/ui/fixture";
import type { CompetitionId } from "@/src/lib/types/competition";
import type { CalendarFixture } from "@/src/lib/types/fixture";
import type { StandingRow } from "@/src/lib/types/standing";
import type { MatchLineups, ProbableLineup } from "@/src/lib/types/lineup";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { getSimulationModelParams } from "@/src/lib/data/simulation-model";
import { buildSimulationModelData, modelSummary, type SimulationModelData } from "@/src/lib/simulation/model-input";

export interface StadiumInfo {
  name: string;
  city: string;
  capacity?: string;
}

const STADIUMS: Record<string, StadiumInfo> = {
  Troyes: { name: "Stade de l'Aube", city: "Troyes", capacity: "20 400 places" },
  Marseille: { name: "Orange Vélodrome", city: "Marseille", capacity: "67 394 places" },
  "Paris-SG": { name: "Parc des Princes", city: "Paris", capacity: "48 583 places" },
  Monaco: { name: "Stade Louis-II", city: "Monaco", capacity: "18 523 places" },
  Lyon: { name: "Groupama Stadium", city: "Décines-Charpieu", capacity: "59 186 places" },
  Lille: { name: "Decathlon Arena - Stade Pierre-Mauroy", city: "Villeneuve-d'Ascq", capacity: "50 186 places" },
  Lens: { name: "Stade Bollaert-Delelis", city: "Lens", capacity: "38 223 places" },
  Rennes: { name: "Roazhon Park", city: "Rennes", capacity: "29 778 places" },
  Nice: { name: "Allianz Riviera", city: "Nice", capacity: "36 178 places" },
  Brest: { name: "Stade Francis-Le Blé", city: "Brest", capacity: "15 220 places" },
  Strasbourg: { name: "Stade de la Meinau", city: "Strasbourg", capacity: "26 109 places" },
  Toulouse: { name: "Stadium de Toulouse", city: "Toulouse", capacity: "33 150 places" },
  Auxerre: { name: "Stade de l'Abbé-Deschamps", city: "Auxerre", capacity: "18 541 places" },
  Angers: { name: "Stade Raymond-Kopa", city: "Angers", capacity: "18 752 places" },
  "Le Havre": { name: "Stade Océane", city: "Le Havre", capacity: "25 178 places" },
  Lorient: { name: "Stade du Moustoir", city: "Lorient", capacity: "18 110 places" },
  "Paris FC": { name: "Stade Charléty", city: "Paris", capacity: "20 000 places" },
  "Le Mans": { name: "Stade Marie-Marvingt", city: "Le Mans", capacity: "25 064 places" },
  // Europa League
  Olympiacos: { name: "Stade Georgios Karaïskákis", city: "Le Pirée", capacity: "32 115 places" },
  "Beşiktaş": { name: "Tüpraş Stadyumu", city: "Istanbul", capacity: "42 590 places" },
  "Sturm Graz": { name: "Merkur Arena", city: "Graz", capacity: "16 364 places" },
  Leverkusen: { name: "BayArena", city: "Leverkusen", capacity: "30 210 places" },
  "Levski Sofia": { name: "Stade Georgi Asparuhov", city: "Sofia", capacity: "25 000 places" },
  Celta: { name: "Stade de Balaídos", city: "Vigo", capacity: "29 000 places" },
  Celtic: { name: "Celtic Park", city: "Glasgow", capacity: "60 411 places" },
  Anderlecht: { name: "Lotto Park", city: "Bruxelles", capacity: "21 500 places" },
};

export function getStadiumInfo(homeTeam: string): StadiumInfo {
  const canonical = resolveTeamName(homeTeam);
  return STADIUMS[canonical] ?? {
    name: "Stade à confirmer",
    city: homeTeam,
  };
}

export interface MatchPresentationData extends MatchMoment {
  match: MatchView;
  /** Score, buteurs et statistiques ; présent si et seulement si le match est terminé (`phase: "after"`). */
  report: MatchReport | null;
  /**
   * Une fois le match commencé, classement et forme sont recalculés sur les résultats de la saison.
   * Faux si ces résultats manquent : on ne montre alors ni l'un ni l'autre, plutôt que ceux du jour.
   */
  hasStatsAtKickoff: boolean;
  competition: CompetitionId;
  competitionLabel: string;
  /** « J15 », « 32es de finale » ; vide si inconnu. */
  stage: string;
  /** Compétition d'où viennent forme et classement : la Ligue 1 pour un match de Coupe. */
  statsLabel: string;
  stadium: StadiumInfo;
  homeStanding?: StandingRow;
  awayStanding?: StandingRow;
  /** Classement complet et actuel de la compétition (classement live du simulateur). */
  standings: readonly StandingRow[];
  homeForm: TeamFormData;
  awayForm: TeamFormData;
  homeCoach: CoachProfile;
  awayCoach: CoachProfile;
  lineups: MatchLineups | null;
  /** Absents déduits de la feuille officielle (Ligue 1 seulement). null : on ne sait pas. */
  sheetAbsences: Record<"home" | "away", SheetAbsence[] | null>;
  editorialPreview: MatchEditorialPreview;
  upcomingMatches: MatchView[];
  isNextMatch: boolean;
  nextMatchId?: number;
  /** Prédiction calibrée et affiches réelles de la journée (Ligue 1 uniquement). */
  simulation?: SimulationModelData;
}

/** Le match tel que publié par la source (journée, tour, stade), absent de la table `matches`. */
async function findFixture(match: MatchView, home: string, away: string): Promise<CalendarFixture | undefined> {
  const fixtures = await getOmFixtures(match.competition);
  return (
    (match.external_id ? fixtures.find((f) => f.externalId === match.external_id) : undefined) ??
    fixtures.find((f) => resolveTeamName(f.homeTeam) === home && resolveTeamName(f.awayTeam) === away)
  );
}

const DAY_MS = 24 * 3600 * 1000;

/** Dernier match de l'équipe, toutes compétitions suivies, s'il date de 4 jours au plus. */
function shortRestOf(
  team: string,
  kickoff: Date,
  sources: { competition: string; matches: readonly SeasonMatch[] }[],
): TeamSheet["shortRest"] {
  const played = sources
    .flatMap(({ competition, matches }) =>
      matches
        .filter((m) => (m.home === team || m.away === team) && new Date(m.date) < kickoff)
        .map((m) => ({ competition, opponent: m.home === team ? m.away : m.home, date: new Date(m.date) })),
    )
    .sort((a, b) => b.date.getTime() - a.date.getTime())[0];
  if (!played) return null;
  const days = Math.round((kickoff.getTime() - played.date.getTime()) / DAY_MS);
  return days <= 4 ? { days, competition: played.competition, opponent: played.opponent } : null;
}

function squadOf(lineup: ProbableLineup | undefined): TeamSheet["squad"] {
  return (lineup?.allSquadPlayers ?? []).map((p) => ({ name: p.displayName, assists: p.assists }));
}

function absentsOf(lineup: ProbableLineup | undefined): TeamSheet["absents"] {
  return (lineup?.unavailable ?? []).map(({ player, reason }) => ({ name: player.displayName, reason, starts: player.starts }));
}

export async function getMatchPresentationData(
  match: MatchView,
): Promise<MatchPresentationData> {
  const homeCanonical = resolveTeamName(match.home_team_name);
  const awayCanonical = resolveTeamName(match.away_team_name);
  const db = (await import("@/src/lib/db")).getDb();
  const { getMatchCustomization } = await import("@om/db");

  const competition = match.competition;
  const isEuropa = competition === "europa";
  const isCup = competition === "coupe";
  const competitionLabel = getCompetition(competition).label;
  // La Coupe n'a ni classement ni statistiques propres : on s'appuie sur la saison de Ligue 1.
  const statsLabel = isEuropa ? "Europa League" : "Ligue 1";
  const fixture = await findFixture(match, homeCanonical, awayCanonical).catch(() => undefined);
  const stage = fixture ? stageLabel(fixture) : "";

  const kickoff = new Date(match.date);
  const seasonYear = currentSeasonYear(kickoff);
  const official =
    fixture?.played && fixture.homeScore != null && fixture.awayScore != null
      ? { home: fixture.homeScore, away: fixture.awayScore }
      : null;
  const played = hasKickedOff(match) ? await getPlayedMatch(match) : null;
  const report = buildMatchReport(official, played);
  const moment = matchMoment(match, report !== null);
  const kickedOff = moment.phase !== "before";
  const finished = moment.phase === "after";

  // 1. Récupération concurrente de toutes les sources selon la compétition
  const [
    standings,
    currentForm,
    upcomingMatches,
    customization,
    ligue1Matches,
    europaMatches,
    pressArticles,
  ] = await Promise.all([
    isEuropa ? getEuropaStandings() : getLigue1Standings(),
    kickedOff ? null : getMatchForm(homeCanonical, awayCanonical, competition),
    getUpcomingMatches(10),
    getMatchCustomization(db, match.id).catch(() => null),
    getSeasonMatches("fra.1", seasonYear),
    getSeasonMatches("uefa.europa", seasonYear),
    getMatchPress(homeCanonical === "Marseille" ? awayCanonical : homeCanonical).catch(() => []),
  ]);

  // En Coupe, un club amateur reçoit souvent dans un autre stade que le sien.
  const stadium: StadiumInfo =
    isCup && fixture?.venue
      ? { name: fixture.venue.name, city: fixture.venue.city ?? homeCanonical }
      : getStadiumInfo(homeCanonical);

  // 2. Profils des équipes, calculés sur les matchs terminés avant le coup d'envoi
  // Le match lui-même est écarté par son identifiant : les deux sources peuvent dater son coup d'envoi autrement.
  const seasonMatches = (isEuropa ? europaMatches : ligue1Matches).filter((m) => m.id !== played?.id);
  const league = buildLeague(seasonMatches, kickoff);
  const homeProfile = buildTeamProfile(seasonMatches, homeCanonical, kickoff);
  const awayProfile = buildTeamProfile(seasonMatches, awayCanonical, kickoff);
  const statsLeague = ESPN_LEAGUES[isEuropa ? "europa" : "ligue1"];
  const table = kickedOff
    ? isEuropa
      ? standingsAtKickoff(buildLeague(leaguePhaseOf(seasonMatches), kickoff), standings)
      : standingsAtKickoff(league, standings, pointAdjustmentsAt(seasonYear, kickoff))
    : standings;
  const standingOf = (team: string) =>
    table.find((s) => resolveTeamName(s.clubName) === team || s.clubName.toLowerCase() === team.toLowerCase());
  const homeStanding = standingOf(homeCanonical);
  const awayStanding = standingOf(awayCanonical);
  const homeForm = currentForm?.home ?? formAtKickoff(homeProfile, competition);
  const awayForm = currentForm?.away ?? formAtKickoff(awayProfile, competition);

  // Même compétition que l'affiche : l'OM aligne souvent un autre onze en Europe qu'en championnat.
  const lastOf = ([last]: typeof homeProfile.matches): LastMatch | null =>
    last ? { league: statsLeague, id: last.id, isHome: last.isHome } : null;
  const [homeFormation, awayFormation, headToHead, lineups] = await Promise.all([
    getUsualFormation(statsLeague, homeProfile.matches),
    getUsualFormation(statsLeague, awayProfile.matches),
    isEuropa ? [] : getLigue1HeadToHead(homeCanonical, awayCanonical, kickoff, ligue1Matches),
    getMatchLineups(match, { home: lastOf(homeProfile.matches), away: lastOf(awayProfile.matches) }, customization),
  ]);

  // Seules les feuilles de Ligue 1 sont archivées.
  const absencesFor = (lineup: ProbableLineup | undefined, { team, matches }: typeof homeProfile) =>
    competition === "ligue1" ? getSheetAbsences(lineup, team, matches.map((m) => m.id)) : null;
  const [homeAbsences, awayAbsences] = await Promise.all([
    absencesFor(lineups?.home, homeProfile),
    absencesFor(lineups?.away, awayProfile),
  ]);

  // 3. Corrections du staff sur les textes (celles des compositions sont déjà appliquées)
  const overrides = readOverrides(customization?.customEditorial);

  // Un match commencé reste « à jouer » en base jusqu'à la synchro : ce n'est plus le prochain.
  const nextMatch = upcomingMatches.find((m) => !hasKickedOff(m));
  const isNextMatch = !isCup && !match.postponed && !kickedOff && (nextMatch ? nextMatch.id === match.id : true);

  // 4. Modèle de prédiction : Ligue 1 uniquement. Hors Ligue 1 (Europe, coupe), aucune force
  // n'est estimée pour l'adversaire : on ne transmet rien et l'interface n'affiche aucune probabilité.
  let simulation: SimulationModelData = { multiplex: null };
  if (competition === "ligue1") {
    try {
      simulation = buildSimulationModelData(
        await getSimulationModelParams(),
        homeStanding?.clubName ?? homeCanonical,
        awayStanding?.clubName ?? awayCanonical,
      );
    } catch (error) {
      console.warn("[match-presentation] Modèle de simulation indisponible :", error);
    }
  }

  // 5. Textes de l'avant-match
  const coachOf = (
    side: "home" | "away",
    canonical: string,
    formation: CoachProfile["formation"],
  ): CoachProfile => ({
    name:
      (side === "home" ? overrides.homeCoach ?? match.home_coach : overrides.awayCoach ?? match.away_coach)?.trim() ||
      null,
    formation,
    style: styleOf(league, canonical),
  });
  const homeCoach = coachOf("home", homeCanonical, homeFormation);
  const awayCoach = coachOf("away", awayCanonical, awayFormation);

  const other = isEuropa
    ? { competition: "Ligue 1", matches: ligue1Matches }
    : { competition: "Europa League", matches: europaMatches };
  const sheetOf = (
    profile: TeamSheet["profile"],
    coach: CoachProfile,
    standing: StandingRow | undefined,
    side: "home" | "away",
  ): TeamSheet => ({
    profile,
    coach: coach.name,
    formation: coach.formation?.formation ?? null,
    // Pas de points en jeu en Coupe : les phrases sur l'écart au classement n'auraient pas de sens.
    standing: !isCup && standing ? { rank: standing.rank, points: standing.points } : null,
    // Blessures et effectif sont ceux du jour : ils ne valent pas pour un match déjà joué.
    squad: finished ? [] : squadOf(lineups?.[side]),
    absents: finished && !customization?.customLineup?.[side] ? [] : absentsOf(lineups?.[side]),
    shortRest: shortRestOf(profile.team, kickoff, [
      { competition: "Ligue 1", matches: ligue1Matches },
      { competition: "Europa League", matches: europaMatches },
    ]),
    otherGoals: {
      competition: other.competition,
      scorers: buildTeamProfile(other.matches, profile.team, kickoff).scorers,
    },
  });

  // Les forces du modèle sont réajustées après coup : une fois le match commencé, seule compte la prédiction
  // consignée au journal, montrée avec les pronos.
  const model = simulation.main && !kickedOff ? modelSummary(simulation.main) : null;
  const composed = composePreview({
    home: sheetOf(homeProfile, homeCoach, homeStanding, "home"),
    away: sheetOf(awayProfile, awayCoach, awayStanding, "away"),
    league,
    headToHead,
    competitionLabel: statsLabel,
    eventLabel: competitionLabel,
    occasion:
      fixture && !fixture.round && !isCup && fixture.matchday > 0
        ? `${ordinal(fixture.matchday, true)} journée ${withDe(competitionLabel)}`
        : [competitionLabel, fixture?.round].filter(Boolean).join(", "),
    kickoff: kickoff.toISOString(),
    stadium: stadium.name,
    daysAhead: kickedOff ? 0 : Math.max(0, Math.round((kickoff.getTime() - Date.now()) / DAY_MS)),
    model: model && { ...model.probabilities, expectedHome: model.expected.home, expectedAway: model.expected.away },
  });
  const textOverrides = { ...overrides };
  delete textOverrides.homeCoach;
  delete textOverrides.awayCoach;
  const paragraphs = overrides.paragraphs ?? composed.paragraphs;
  const editorialPreview: MatchEditorialPreview = {
    ...composed,
    ...textOverrides,
    readTimeMinutes: readTimeOf(paragraphs),
    dataThrough: [homeProfile.matches[0]?.date, awayProfile.matches[0]?.date].filter(Boolean).sort().pop() ?? null,
    // Avant-match figé : la presse parue depuis raconte la suite.
    pressArticles: kickedOff
      ? pressArticles.filter(({ publishedAt }) => publishedAt && new Date(publishedAt) < kickoff)
      : pressArticles,
    overrides,
  };

  return {
    ...moment,
    match,
    report,
    hasStatsAtKickoff: seasonMatches.length > 0,
    competition,
    competitionLabel,
    stage,
    statsLabel,
    stadium,
    homeStanding,
    awayStanding,
    standings,
    homeForm,
    awayForm,
    homeCoach,
    awayCoach,
    lineups,
    sheetAbsences: { home: homeAbsences, away: awayAbsences },
    editorialPreview,
    upcomingMatches,
    isNextMatch,
    nextMatchId: nextMatch?.id,
    simulation,
  };
}
