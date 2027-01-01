/**
 * Les actus que le site écrit lui-même, à partir des données déjà synchronisées. Code pur : les lectures sont
 * dans `lib/data/news.ts`.
 *
 * Une actu n'existe que si ses données la justifient aujourd'hui. Elle ne répète pas les autres blocs de la Une :
 * la chance de l'OM en course à l'Europe et son évolution, par exemple, sont déjà à côté du classement.
 */
import { scoreOutcome, type MatchOutcome, type Scoreline } from "@om/db/prediction-points";
import { getCompetition } from "@/src/lib/data/competitions";
import { matchMoment } from "@/src/lib/match/phase";
import type { ModelPick } from "@/src/lib/predictions/types";
import type { CompetitionId } from "@/src/lib/types/competition";
import type { CalendarFixture } from "@/src/lib/types/fixture";
import type { NewsPoster, OwnNews } from "@/src/lib/types/news";
import type { StandingRow } from "@/src/lib/types/standing";
import type { EuropeRace } from "@/src/lib/ui/europe-race";
import { stageLabel } from "@/src/lib/ui/fixture";
import { isOmTeam, shortTeamName } from "@/src/lib/ui/teams";

const SOURCE = "OM Analytics";
const PARIS_TZ = "Europe/Paris";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Un avant-match apparaît 4 jours avant ; un résultat reste une semaine. */
const PREVIEW_WINDOW = 4 * DAY;
const RESULT_WINDOW = 7 * DAY;
/** Une statistique de saison couvre une trêve, pas l'intersaison. */
const STATS_WINDOW = 28 * DAY;
const MATCH_DURATION = 2 * HOUR;

const MIN_WINS_IN_A_ROW = 3;
const MIN_UNBEATEN = 4;
const MIN_WINLESS = 3;
/** Matchs joués à domicile, et autant à l'extérieur, avant de comparer les deux bilans. */
const MIN_VENUE_MATCHES = 3;
/** En dessous, le bilan du modèle ne veut rien dire : on ne raconte que son dernier match. */
const MIN_MODEL_MATCHES = 3;

export interface OwnNewsData {
  /** Matchs de l'OM, toutes compétitions, par date. */
  fixtures: readonly CalendarFixture[];
  standings: Partial<Record<CompetitionId, readonly StandingRow[]>>;
  race: EuropeRace | null;
  /** Par `externalId` : la page du match, et ce que le modèle avait écrit avant le coup d'envoi. */
  matches: Readonly<Record<string, { id: number; pick: ModelPick | null }>>;
}

export interface OwnNewsSet {
  /** L'actu du moment, qui ouvre la rubrique : avant-match, sinon dernier résultat. */
  lead: OwnNews | null;
  /** De quoi compléter la rubrique quand la presse n'y suffit pas, par ordre d'intérêt. */
  others: OwnNews[];
}

interface PlayedMatch {
  fixture: CalendarFixture;
  isHome: boolean;
  opponent: string;
  score: Scoreline;
  outcome: "win" | "draw" | "loss";
  endedAt: number;
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const ordinal = (rank: number) => (rank === 1 ? "1er" : `${rank}e`);
const iso = (time: number) => new Date(time).toISOString();
const formatParis = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: PARIS_TZ }).format(new Date(date));

function toPlayed(fixture: CalendarFixture): PlayedMatch[] {
  if (!fixture.played || fixture.homeScore == null || fixture.awayScore == null) return [];
  const isHome = isOmTeam(fixture.homeTeam);
  const diff = (fixture.homeScore - fixture.awayScore) * (isHome ? 1 : -1);
  return [
    {
      fixture,
      isHome,
      opponent: isHome ? fixture.awayTeam : fixture.homeTeam,
      score: { home: fixture.homeScore, away: fixture.awayScore },
      outcome: diff > 0 ? "win" : diff < 0 ? "loss" : "draw",
      endedAt: new Date(fixture.date).getTime() + MATCH_DURATION,
    },
  ];
}

const finalScore = ({ fixture, score }: PlayedMatch) =>
  `${fixture.homeTeam} ${score.home}-${score.away} ${fixture.awayTeam}`;

const roundLabel = (fixture: CalendarFixture) =>
  [getCompetition(fixture.competition).label, stageLabel(fixture)].filter(Boolean).join(", ");

interface OwnNewsDraft extends Omit<OwnNews, "kind" | "source" | "publishedAt" | "poster"> {
  /** Moment du fait raconté. */
  at: number;
  poster: Omit<NewsPoster, "pitch"> & Partial<Pick<NewsPoster, "pitch">>;
}

function ownNews({ at, poster, ...rest }: OwnNewsDraft): OwnNews {
  return { ...rest, kind: "own", source: SOURCE, publishedAt: iso(at), poster: { ...poster, pitch: poster.pitch ?? false } };
}

function kickoffDay(fixture: CalendarFixture, now: number): string {
  const parisDay = (time: number | string) => Date.parse(new Intl.DateTimeFormat("fr-CA", { timeZone: PARIS_TZ }).format(new Date(time)));
  const daysAway = Math.round((parisDay(fixture.date) - parisDay(now)) / DAY);
  if (daysAway === 0) return "aujourd'hui";
  return daysAway === 1 ? "demain" : formatParis(fixture.date, { weekday: "long" });
}

function previewNews(fixture: CalendarFixture, { standings }: OwnNewsData, url: string, now: number): OwnNews {
  const isHome = isOmTeam(fixture.homeTeam);
  const opponent = isHome ? fixture.awayTeam : fixture.homeTeam;
  const time = fixture.timeTbd
    ? "(horaire à confirmer)"
    : `à ${formatParis(fixture.date, { hour: "2-digit", minute: "2-digit" }).replace(":", "h")}`;
  const table = standings[fixture.competition] ?? [];
  const om = table.find((row) => row.isOm);
  const opp = table.find((row) => row.clubName === opponent);
  const ranks = om && opp ? ` ${opponent} est ${ordinal(opp.rank)} (${opp.points} pts), l'OM ${ordinal(om.rank)} (${om.points} pts).` : "";
  return ownNews({
    id: `own-preview-${fixture.competition}-${fixture.date.slice(0, 10)}`,
    category: "match",
    title: `L'OM ${isHome ? "reçoit" : "se déplace chez"} ${opponent} ${kickoffDay(fixture, now)} ${time}`,
    excerpt: `${roundLabel(fixture)}.${ranks}`,
    url,
    at: Math.min(now, new Date(fixture.date).getTime() - DAY),
    poster: { kicker: "Avant-match", top: "OM", link: isHome ? "reçoit" : "chez", bottom: shortTeamName(opponent), line: roundLabel(fixture), pitch: true },
  });
}

const VERDICTS = { win: "Victoire", draw: "Match nul", loss: "Défaite" } as const;

function resultNews(match: PlayedMatch, { standings }: OwnNewsData, url: string): OwnNews {
  const { fixture, isHome, opponent, score, outcome } = match;
  const omFirst = isHome ? [score.home, score.away] : [score.away, score.home];
  const om = standings[fixture.competition]?.find((row) => row.isOm);
  const rank = om
    ? ` L'OM ${fixture.competition === "ligue1" ? `est ${ordinal(om.rank)}` : `pointe au ${ordinal(om.rank)} rang de la phase de ligue`} avec ${plural(om.points, "point")}.`
    : "";
  return ownNews({
    id: `own-result-${fixture.competition}-${fixture.date.slice(0, 10)}`,
    category: "match",
    title: `${VERDICTS[outcome]} ${omFirst.join("-")} ${isHome ? "face à" : "sur la pelouse de"} ${opponent}`,
    excerpt: `${roundLabel(fixture)} : ${finalScore(match)}.${rank}`,
    url,
    at: match.endedAt,
    poster: {
      kicker: "Résultat",
      top: "OM",
      link: VERDICTS[outcome].toLowerCase(),
      bottom: `${omFirst.join("–")} ${shortTeamName(opponent)}`,
      line: roundLabel(fixture),
      pitch: true,
    },
  });
}

/** Série en cours, toutes compétitions. */
function streakNews(played: readonly PlayedMatch[], at: number): OwnNews | null {
  const recent = [...played].reverse();
  // En Coupe, un nul cache une séance de tirs au but dont le calendrier ne donne pas l'issue : la série s'arrête là.
  const unclear = recent.findIndex((m) => m.fixture.competition === "coupe" && m.outcome === "draw");
  const known = unclear < 0 ? recent : recent.slice(0, unclear);
  const count = (matches: (m: PlayedMatch) => boolean) => {
    const end = known.findIndex((m) => !matches(m));
    return end < 0 ? known.length : end;
  };
  const wins = count((m) => m.outcome === "win");
  const unbeaten = count((m) => m.outcome !== "loss");
  const winless = count((m) => m.outcome !== "win");

  const streak =
    unbeaten >= MIN_UNBEATEN && unbeaten > wins
      ? { length: unbeaten, title: `L'OM reste sur ${unbeaten} matchs sans défaite`, link: "matchs", bottom: "sans défaite" }
      : wins >= MIN_WINS_IN_A_ROW
        ? { length: wins, title: `L'OM reste sur ${wins} victoires de suite`, link: "victoires", bottom: "de suite" }
        : winless >= MIN_WINLESS
          ? { length: winless, title: `L'OM n'a pas gagné lors de ses ${winless} derniers matchs`, link: "matchs", bottom: "sans victoire" }
          : null;
  if (!streak) return null;

  const matches = known.slice(0, streak.length);
  const since = formatParis(matches[matches.length - 1].fixture.date, { day: "numeric", month: "long" });
  return ownNews({
    id: "own-streak",
    category: "match",
    title: streak.title,
    excerpt: `Depuis le ${since}, toutes compétitions confondues : ${record(matches)}.`,
    url: "/calendrier",
    at,
    poster: { kicker: "La série", top: String(streak.length), link: streak.link, bottom: streak.bottom, line: "Toutes compétitions" },
  });
}

const tally = (matches: readonly PlayedMatch[]) => ({
  won: matches.filter((m) => m.outcome === "win").length,
  drawn: matches.filter((m) => m.outcome === "draw").length,
  lost: matches.filter((m) => m.outcome === "loss").length,
});

/** « 5 victoires et 1 nul », sans les lignes à zéro. */
function record(matches: readonly PlayedMatch[]): string {
  const { won, drawn, lost } = tally(matches);
  const parts = [won && plural(won, "victoire"), drawn && plural(drawn, "nul"), lost && plural(lost, "défaite")].filter((p) => p !== 0);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}` : String(parts[0]);
}

/** Le rival de l'OM en course à l'Europe : celui qui le suit, ou le dernier des mieux placés s'il est derrière. */
function raceNews(race: EuropeRace, at: number): OwnNews | null {
  const { contenders, places, matchday } = race;
  const omIndex = contenders.findIndex((c) => c.isOm);
  const om = contenders[omIndex];
  // Place acquise ou perdue : il n'y a plus de course à raconter.
  if (!om || om.probability === 0 || om.probability === 1) return null;
  const chasing = omIndex >= places;
  const rival = contenders[chasing ? places - 1 : omIndex + 1];
  if (!rival || rival.probability === 0) return null;
  return ownNews({
    id: "own-race",
    category: "club",
    title: chasing
      ? `Course à l'Europe : ${rival.clubName}, le club à dépasser pour l'OM`
      : `Course à l'Europe : ${rival.clubName}, premier poursuivant de l'OM`,
    excerpt: `${rival.clubName} : ${rival.label} de chances de finir dans les ${places} premiers, selon notre projection après la J${matchday}.`,
    url: "/classement",
    at,
    poster: {
      kicker: "La course à l'Europe",
      top: chasing ? "OM" : shortTeamName(rival.clubName),
      link: "à la poursuite de",
      bottom: chasing ? shortTeamName(rival.clubName) : "OM",
      line: `Projection après la J${matchday}`,
    },
  });
}

/** Le modèle face aux résultats de l'OM : son bilan de la saison, ou son dernier match tant qu'il est trop court. */
function modelNews(played: readonly PlayedMatch[], { matches }: OwnNewsData, now: number): OwnNews | null {
  const judged = played.flatMap((match) => {
    const known = match.fixture.externalId ? matches[match.fixture.externalId] : undefined;
    return known?.pick ? [{ match, id: known.id, pick: known.pick, found: known.pick.outcome === scoreOutcome(match.score) }] : [];
  });
  const last = judged[judged.length - 1];
  if (!last || now - last.match.endedAt > STATS_WINDOW) return null;

  const common = { id: "own-model", category: "match", url: `/simulation/${last.id}`, at: last.match.endedAt } as const;
  if (judged.length >= MIN_MODEL_MATCHES) {
    const found = judged.filter((j) => j.found).length;
    return ownNews({
      ...common,
      title: `Matchs de l'OM : notre modèle a vu juste ${found} fois sur ${judged.length}`,
      excerpt: "En Ligue 1 cette saison, sur les seuls matchs où sa prédiction était écrite avant le coup d'envoi.",
      poster: { kicker: "Le modèle", top: `${found} sur ${judged.length}`, link: "résultats trouvés par", bottom: "le modèle", line: "Ligue 1 · cette saison" },
    });
  }

  const { fixture } = last.match;
  const versus = `${shortTeamName(fixture.homeTeam)}–${shortTeamName(fixture.awayTeam)}`;
  const favourite: Record<MatchOutcome, string> = {
    home: `une victoire de ${fixture.homeTeam}`,
    draw: "un match nul",
    away: `une victoire de ${fixture.awayTeam}`,
  };
  return ownNews({
    ...common,
    title: last.found ? `Notre modèle avait vu juste sur ${versus}` : `Notre modèle s'est trompé sur ${versus}`,
    excerpt: `Avant le match, il jugeait plus probable ${favourite[last.pick.outcome]} (${Math.round(last.pick.probability * 100)} %). Score final : ${finalScore(last.match)}.`,
    poster: {
      kicker: "Le modèle",
      top: "Le modèle",
      link: last.found ? "a vu juste sur" : "s'est trompé sur",
      bottom: versus,
      line: roundLabel(fixture),
    },
  });
}

/** Où l'OM prend ses points en Ligue 1. */
function venueNews(played: readonly PlayedMatch[], at: number): OwnNews | null {
  const league = played.filter((m) => m.fixture.competition === "ligue1");
  const home = league.filter((m) => m.isHome);
  const away = league.filter((m) => !m.isHome);
  if (Math.min(home.length, away.length) < MIN_VENUE_MATCHES) return null;
  const pointsPerMatch = (matches: readonly PlayedMatch[]) => (3 * tally(matches).won + tally(matches).drawn) / matches.length;
  const gap = pointsPerMatch(home) - pointsPerMatch(away);
  if (gap === 0) return null;
  const short = (matches: readonly PlayedMatch[]) => {
    const { won, drawn, lost } = tally(matches);
    return [won && `${won}V`, drawn && `${drawn}N`, lost && `${lost}D`].filter(Boolean).join(" ");
  };
  return ownNews({
    id: "own-venue",
    category: "match",
    title: `En Ligue 1, l'OM réussit mieux ${gap > 0 ? "à domicile qu'à l'extérieur" : "à l'extérieur qu'à domicile"}`,
    excerpt: `À domicile : ${record(home)}. À l'extérieur : ${record(away)}.`,
    url: "/calendrier",
    at,
    poster: {
      kicker: "Domicile / extérieur",
      top: short(gap > 0 ? home : away),
      link: gap > 0 ? "à domicile, et dehors" : "dehors, et à domicile",
      bottom: short(gap > 0 ? away : home),
      line: "Bilans en Ligue 1",
    },
  });
}

export function buildOwnNews(data: OwnNewsData, now = Date.now()): OwnNewsSet {
  const played = data.fixtures.flatMap(toPlayed);
  const last = played[played.length - 1];
  const next = data.fixtures.find((f) => !f.played && !f.postponed && new Date(f.date).getTime() > now);
  const pageOf = (fixture: CalendarFixture) => {
    const match = fixture.externalId ? data.matches[fixture.externalId] : undefined;
    return match ? `/simulation/${match.id}` : "/calendrier";
  };
  const preview =
    next && new Date(next.date).getTime() - now <= PREVIEW_WINDOW ? previewNews(next, data, pageOf(next), now) : null;

  // Un match terminé dont le résultat n'est pas encore connu peut démentir tout le reste.
  const resultMissing = data.fixtures.some(
    (f) => !f.played && matchMoment({ date: f.date, postponed: f.postponed ?? false, time_tbd: f.timeTbd }, false, now).resultPending,
  );
  if (!last || resultMissing) return { lead: preview, others: [] };

  const result = now - last.endedAt <= RESULT_WINDOW ? resultNews(last, data, pageOf(last.fixture)) : null;
  const current = now - last.endedAt <= STATS_WINDOW;
  const others = [
    preview && result,
    current ? streakNews(played, last.endedAt) : null,
    current && data.race ? raceNews(data.race, last.endedAt) : null,
    modelNews(played, data, now),
    current ? venueNews(played, last.endedAt) : null,
  ].filter((item): item is OwnNews => item !== null);
  return { lead: preview ?? result, others };
}
