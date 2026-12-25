import type { MatchView } from "@om/db";
import { currentSeasonYear } from "@om/db/season";
import { getOmFixtures } from "@/src/lib/data/calendar";
import { getCompetition, getLigue1Standings, getEuropaStandings } from "@/src/lib/data/competitions";
import { getFootballSnapshot } from "@/src/lib/data/football";
import { getMatchLineups } from "@/src/lib/data/match-lineups";
import type { CoachProfile } from "@/src/lib/data/coaches";
import { getMatchPress, readOverrides, readTimeOf, type MatchEditorialPreview } from "@/src/lib/data/match-preview";
import { findPlayed, getLigue1SeasonMatches } from "@/src/lib/data/season-matches";
import { getLigue1HeadToHead } from "@/src/lib/data/head-to-head";
import { composePreview, styleOf, type TeamSheet } from "@/src/lib/preview/compose";
import { buildLeague, buildTeamProfile } from "@/src/lib/preview/season-stats";
import { formAtKickoff, standingsAtKickoff } from "@/src/lib/match/at-kickoff";
import type { TeamFormData } from "@/src/lib/match/form";
import { matchMoment, type MatchMoment } from "@/src/lib/match/phase";
import { buildMatchReport, type MatchReport } from "@/src/lib/match/report";
import { isTracked } from "@/src/lib/match/tracking";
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
  /** Score, avec buteurs et statistiques si une source les donne ; présent si et seulement si le match est terminé (`phase: "after"`). */
  report: MatchReport | null;
  /**
   * Résultats de la saison connus : la forme en vient, comme le classement une fois le match commencé.
   * Faux s'ils manquent (Europa League, synchro pas encore passée) : on le dit, sans rien afficher à la place.
   */
  hasSeasonResults: boolean;
  /** Les résultats de cette compétition arrivent automatiquement. */
  isTracked: boolean;
  /** Date de la dernière mise à jour du classement, s'il ne bouge plus. */
  standingsFrozenAt: string | null;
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
  lineups: MatchLineups;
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

/** Absents déclarés par la rédaction. */
function absentsOf(lineup: ProbableLineup): TeamSheet["absents"] {
  return (lineup.unavailable ?? []).map(({ player, reason }) => ({ name: player.displayName, reason, starts: player.starts }));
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
  const ligue1Matches = await getLigue1SeasonMatches(seasonYear);
  const played = competition === "ligue1" && hasKickedOff(match) ? findPlayed(match, ligue1Matches) : null;
  const report = buildMatchReport(official, played);
  const moment = matchMoment(match, report !== null);
  const kickedOff = moment.phase !== "before";

  // 1. Récupération concurrente de toutes les sources selon la compétition
  const [
    standings,
    upcomingMatches,
    customization,
    pressArticles,
    frozenSnapshot,
  ] = await Promise.all([
    isEuropa ? getEuropaStandings() : getLigue1Standings(),
    getUpcomingMatches(10),
    getMatchCustomization(db, match.id).catch(() => null),
    getMatchPress(homeCanonical === "Marseille" ? awayCanonical : homeCanonical).catch(() => []),
    isEuropa ? getFootballSnapshot("europa") : null,
  ]);

  // En Coupe, un club amateur reçoit souvent dans un autre stade que le sien.
  const stadium: StadiumInfo =
    isCup && fixture?.venue
      ? { name: fixture.venue.name, city: fixture.venue.city ?? homeCanonical }
      : getStadiumInfo(homeCanonical);

  // 2. Profils des équipes, calculés sur les matchs terminés avant le coup d'envoi
  const seasonMatches = (isEuropa ? [] : ligue1Matches).filter((m) => m.id !== played?.id);
  const league = buildLeague(seasonMatches, kickoff);
  const homeProfile = buildTeamProfile(seasonMatches, homeCanonical, kickoff);
  const awayProfile = buildTeamProfile(seasonMatches, awayCanonical, kickoff);
  const table = kickedOff
    ? standingsAtKickoff(league, standings)
    : standings;
  const standingOf = (team: string) =>
    table.find((s) => resolveTeamName(s.clubName) === team || s.clubName.toLowerCase() === team.toLowerCase());
  const homeStanding = standingOf(homeCanonical);
  const awayStanding = standingOf(awayCanonical);
  const homeForm = formAtKickoff(homeProfile, competition);
  const awayForm = formAtKickoff(awayProfile, competition);

  const [headToHead, lineups] = await Promise.all([
    isEuropa ? [] : getLigue1HeadToHead(homeCanonical, awayCanonical, kickoff, ligue1Matches),
    getMatchLineups(match, customization),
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
  const coachOf = (side: "home" | "away", canonical: string): CoachProfile => ({
    name:
      (side === "home" ? overrides.homeCoach ?? match.home_coach : overrides.awayCoach ?? match.away_coach)?.trim() ||
      null,
    style: styleOf(league, canonical),
  });
  const homeCoach = coachOf("home", homeCanonical);
  const awayCoach = coachOf("away", awayCanonical);

  const sheetOf = (
    profile: TeamSheet["profile"],
    coach: CoachProfile,
    standing: StandingRow | undefined,
    lineup: ProbableLineup,
  ): TeamSheet => ({
    profile,
    coach: coach.name,
    formation: null,
    // Pas de points en jeu en Coupe : les phrases sur l'écart au classement n'auraient pas de sens.
    standing: !isCup && standing ? { rank: standing.rank, points: standing.points } : null,
    squad: [],
    absents: absentsOf(lineup),
    // Les matchs européens ne sont pas suivis : dire qui a eu le moins de repos serait hasardeux.
    shortRest: null,
  });

  // Les forces du modèle sont réajustées après coup : une fois le match commencé, seule compte la prédiction
  // consignée au journal, montrée avec les pronos.
  const model = simulation.main && !kickedOff ? modelSummary(simulation.main) : null;
  const composed = composePreview({
    home: sheetOf(homeProfile, homeCoach, homeStanding, lineups.home),
    away: sheetOf(awayProfile, awayCoach, awayStanding, lineups.away),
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
    hasSeasonResults: seasonMatches.length > 0,
    isTracked: isTracked(competition),
    standingsFrozenAt: frozenSnapshot?.syncedAt ?? null,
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
    editorialPreview,
    upcomingMatches,
    isNextMatch,
    nextMatchId: nextMatch?.id,
    simulation,
  };
}
