/**
 * Statistiques d'équipe calculées à partir des matchs terminés d'une compétition.
 * Fonctions pures : tout est arrêté à une date, pour qu'un match déjà joué garde
 * l'avant-match qu'il avait au coup d'envoi.
 */

export interface SeasonMatch {
  id: string;
  /** Coup d'envoi, ISO UTC. */
  date: string;
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
}

export type Result = "V" | "N" | "D";

export interface TeamMatch {
  id: string;
  date: string;
  opponent: string;
  isHome: boolean;
  goalsFor: number;
  goalsAgainst: number;
  result: Result;
}

export interface Record3 {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface TeamProfile {
  team: string;
  /** Du plus récent au plus ancien. */
  matches: TeamMatch[];
  overall: Record3;
  home: Record3;
  away: Record3;
  cleanSheets: number;
}

function emptyRecord(): Record3 {
  return { played: 0, won: 0, drawn: 0, lost: 0, points: 0, goalsFor: 0, goalsAgainst: 0 };
}

function addTo(record: Record3, gf: number, ga: number, result: Result) {
  record.played += 1;
  record.goalsFor += gf;
  record.goalsAgainst += ga;
  if (result === "V") record.won += 1;
  else if (result === "N") record.drawn += 1;
  else record.lost += 1;
  record.points += result === "V" ? 3 : result === "N" ? 1 : 0;
}

export function buildTeamProfile(all: readonly SeasonMatch[], team: string, before: Date): TeamProfile {
  const own = all
    .filter((m) => (m.home === team || m.away === team) && new Date(m.date) < before)
    .sort((a, b) => b.date.localeCompare(a.date));

  const profile: TeamProfile = {
    team,
    matches: [],
    overall: emptyRecord(),
    home: emptyRecord(),
    away: emptyRecord(),
    cleanSheets: 0,
  };

  for (const m of own) {
    const isHome = m.home === team;
    const gf = isHome ? m.homeGoals : m.awayGoals;
    const ga = isHome ? m.awayGoals : m.homeGoals;
    const result: Result = gf > ga ? "V" : gf < ga ? "D" : "N";

    profile.matches.push({
      id: m.id,
      date: m.date,
      opponent: isHome ? m.away : m.home,
      isHome,
      goalsFor: gf,
      goalsAgainst: ga,
      result,
    });
    addTo(profile.overall, gf, ga, result);
    addTo(isHome ? profile.home : profile.away, gf, ga, result);
    if (ga === 0) profile.cleanSheets += 1;
  }
  return profile;
}

/** Profils de toutes les équipes présentes dans les matchs. */
export function buildLeague(all: readonly SeasonMatch[], before: Date): TeamProfile[] {
  const teams = new Set(all.flatMap((m) => [m.home, m.away]));
  return [...teams].map((t) => buildTeamProfile(all, t, before)).filter((p) => p.overall.played > 0);
}

/** Classement recalculé à la date d'arrêt : points, différence de buts, buts marqués. */
export function tableOf(league: readonly TeamProfile[]): { team: string; rank: number; points: number }[] {
  const diff = (p: TeamProfile) => p.overall.goalsFor - p.overall.goalsAgainst;
  return [...league]
    .sort((a, b) => b.overall.points - a.overall.points || diff(b) - diff(a) || b.overall.goalsFor - a.overall.goalsFor)
    .map((p, i) => ({ team: p.team, rank: i + 1, points: p.overall.points }));
}

export interface MetricRank {
  value: number;
  rank: number;
  /** Nombre d'équipes à la même valeur, celle-ci comprise. */
  tied: number;
  size: number;
  /** De -1 (dernier) à 1 (premier) ; les ex æquo se partagent leur rang moyen. */
  edge: number;
}

/** Rang d'une équipe sur une mesure. `best: "low"` quand une petite valeur est la meilleure. */
export function rankOn(
  league: readonly TeamProfile[],
  team: string,
  metric: (p: TeamProfile) => number | null | undefined,
  best: "high" | "low" = "high",
): MetricRank | null {
  const values = league.flatMap((p) => {
    const value = metric(p);
    return value === null || value === undefined ? [] : [{ team: p.team, value }];
  });
  const mine = values.find((v) => v.team === team);
  if (!mine || values.length < 8) return null;
  const better = values.filter((v) => (best === "high" ? v.value > mine.value : v.value < mine.value)).length;
  const tied = values.filter((v) => v.value === mine.value).length;
  const middle = (values.length + 1) / 2;
  const averageRank = better + (tied + 1) / 2;
  return { value: mine.value, rank: better + 1, tied, size: values.length, edge: (middle - averageRank) / (middle - 1) };
}

/** Longueur de la série en cours, en partant du match le plus récent. */
export function streak(matches: readonly TeamMatch[], test: (m: TeamMatch) => boolean): number {
  const stop = matches.findIndex((m) => !test(m));
  return stop === -1 ? matches.length : stop;
}
