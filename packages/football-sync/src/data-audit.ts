/**
 * Contrôle quotidien des données : compare la base, les instantanés synchronisés et ESPN.
 * Fonctions pures : elles reçoivent les données déjà chargées et renvoient des écarts, sans rien corriger.
 * Le chargement et l'écriture du rapport sont dans `data-audit-cli.ts`.
 */
import type { MatchView, PlayerView, SnapshotFixture, SnapshotStanding } from "@om/db";
import { parisMinute } from "./dates";
import type { RosterPlayer } from "./espn-roster";
import { isPlaceholder, kickoffOf } from "./sync-matches";
import { matchRoster, rosterGaps } from "./sync-players";
import { canonicalTeamName } from "./teams";

export const AUDIT_CATEGORIES = {
  dbSnapshot: "Matchs : base ↔ instantané synchronisé",
  snapshotEspn: "Calendrier Ligue 1 de l'OM : instantané ↔ ESPN",
  standings: "Classement Ligue 1 : instantané ↔ ESPN",
  squad: "Effectif de l'OM : base ↔ ESPN",
} as const;

export type AuditCategory = keyof typeof AUDIT_CATEGORIES;

export interface Discrepancy {
  category: AuditCategory;
  /** Ce qui diffère : une affiche, un club, un joueur. */
  subject: string;
  detail: string;
}

/**
 * Écart vérifié sur une source officielle, où la base a raison : il n'est plus signalé.
 * Il ne couvre que cet écart exact (mêmes sujet et détail, donc mêmes valeurs) : si l'une des sources
 * change, l'écart réapparaît.
 */
export interface KnownDiscrepancy extends Discrepancy {
  /** Pourquoi la base a raison. */
  reason: string;
  /** Date de la vérification (AAAA-MM-JJ). */
  verifiedOn: string;
}

const sameDiscrepancy = (a: Discrepancy, b: Discrepancy) =>
  a.category === b.category && a.subject === b.subject && a.detail === b.detail;

/** Sépare les écarts à signaler des écarts déjà vérifiés. */
export function splitKnownDiscrepancies(
  discrepancies: readonly Discrepancy[],
  known: readonly KnownDiscrepancy[],
): { open: Discrepancy[]; acknowledged: KnownDiscrepancy[] } {
  const open: Discrepancy[] = [];
  const acknowledged: KnownDiscrepancy[] = [];
  for (const discrepancy of discrepancies) {
    const entry = known.find((k) => sameDiscrepancy(k, discrepancy));
    if (entry) acknowledged.push(entry);
    else open.push(discrepancy);
  }
  return { open, acknowledged };
}

const parisDay = (date: Date | string) => parisMinute(date).slice(0, 10);

type Teams = Pick<SnapshotFixture, "homeTeam" | "awayTeam">;
const fixtureLabel = (f: Teams & Pick<SnapshotFixture, "competition">) => `${f.homeTeam} – ${f.awayTeam} (${f.competition})`;
const teamsKey = (f: Teams) => `${canonicalTeamName(f.homeTeam)}|${canonicalTeamName(f.awayTeam)}`;
const isKnown = (f: Teams) => !isPlaceholder(f.homeTeam) && !isPlaceholder(f.awayTeam);
const scoreline = (f: Pick<SnapshotFixture, "homeScore" | "awayScore">) => `${f.homeScore}-${f.awayScore}`;
/** Même règle que la synchro : un match joué n'est jamais « reporté ». */
const isPostponed = (f: Pick<SnapshotFixture, "postponed" | "played">) => f.postponed === true && !f.played;

/**
 * Table `matches` ↔ instantanés, par identifiant chez la source : ce que la synchro aurait dû écrire.
 * Les affiches à déterminer (tirage à venir) sont ignorées, comme par la synchro.
 */
export function compareDbWithSnapshot(rows: readonly MatchView[], fixtures: readonly SnapshotFixture[]): Discrepancy[] {
  const byExternalId = new Map(rows.flatMap((row) => (row.external_id ? [[row.external_id, row] as const] : [])));

  return fixtures.flatMap((fixture) => {
    if (!fixture.externalId || !isKnown(fixture)) return [];
    const gap = (detail: string): Discrepancy => ({ category: "dbSnapshot", subject: fixtureLabel(fixture), detail });
    const row = byExternalId.get(fixture.externalId);
    if (!row) return [gap(`absent de la base (${fixture.externalId})`)];

    const gaps: Discrepancy[] = [];
    if (teamsKey({ homeTeam: row.home_team_name, awayTeam: row.away_team_name }) !== teamsKey(fixture)) {
      gaps.push(gap(`affiche en base : ${row.home_team_name} – ${row.away_team_name}`));
    }
    const kickoff = kickoffOf(fixture);
    if (row.date.getTime() !== kickoff.getTime()) {
      gaps.push(gap(`coup d'envoi ${parisMinute(row.date)} en base, ${parisMinute(kickoff)} attendu`));
    }
    if (row.postponed !== isPostponed(fixture)) {
      gaps.push(gap(row.postponed ? "reporté en base, pas selon la source" : "reporté selon la source, pas en base"));
    }
    if (row.played !== fixture.played) {
      gaps.push(
        gap(
          row.played
            ? `joué en base (${row.home_score}-${row.away_score}), à jouer selon la source : score simulé ?`
            : `joué selon la source (${scoreline(fixture)}), à jouer en base`,
        ),
      );
    } else if (fixture.played && (row.home_score !== fixture.homeScore || row.away_score !== fixture.awayScore)) {
      gaps.push(gap(`score ${row.home_score}-${row.away_score} en base, ${scoreline(fixture)} selon la source`));
    }
    return gaps;
  });
}

/**
 * Instantané ↔ ESPN, par affiche (équipes canoniques). Une affiche présente deux fois (phase de ligue puis
 * élimination directe) est associée au match le plus proche en date. La date est comparée à la minute quand
 * les deux horaires sont confirmés, au jour (heure de Paris) sinon.
 */
export function compareSnapshotWithEspn(
  fixtures: readonly SnapshotFixture[],
  espn: readonly SnapshotFixture[],
): Discrepancy[] {
  const pool = espn.filter(isKnown);
  const gaps: Discrepancy[] = [];
  const distance = (a: SnapshotFixture, b: SnapshotFixture) =>
    Math.abs(new Date(a.date).getTime() - new Date(b.date).getTime());

  for (const fixture of fixtures.filter(isKnown)) {
    const gap = (detail: string) => gaps.push({ category: "snapshotEspn", subject: fixtureLabel(fixture), detail });
    const [match] = pool
      .filter((e) => teamsKey(e) === teamsKey(fixture))
      .sort((a, b) => distance(a, fixture) - distance(b, fixture));
    if (!match) {
      gap("absent chez ESPN");
      continue;
    }
    pool.splice(pool.indexOf(match), 1);

    const precise = !fixture.timeTbd && !match.timeTbd;
    const [ours, theirs] = [fixture.date, match.date].map(precise ? parisMinute : parisDay);
    if (ours !== theirs) gap(`date ${ours} dans l'instantané, ${theirs} chez ESPN`);
    if (isPostponed(fixture) !== isPostponed(match)) {
      gap(isPostponed(fixture) ? "reporté dans l'instantané, pas chez ESPN" : "reporté chez ESPN, pas dans l'instantané");
    }
    if (fixture.played !== match.played) {
      gap(
        fixture.played
          ? `joué dans l'instantané (${scoreline(fixture)}), à jouer chez ESPN`
          : `joué chez ESPN (${scoreline(match)}), à jouer dans l'instantané`,
      );
    } else if (fixture.played && scoreline(fixture) !== scoreline(match)) {
      gap(`score ${scoreline(fixture)} dans l'instantané, ${scoreline(match)} chez ESPN`);
    }
  }

  for (const match of pool) {
    gaps.push({ category: "snapshotEspn", subject: fixtureLabel(match), detail: `absent de l'instantané (${match.externalId ?? "sans identifiant"})` });
  }
  return gaps;
}

/** Classement de l'instantané ↔ ESPN, par club : matchs joués et points. */
export function compareStandings(
  standings: readonly SnapshotStanding[],
  espn: readonly SnapshotStanding[],
): Discrepancy[] {
  const gap = (subject: string, detail: string): Discrepancy => ({ category: "standings", subject, detail });
  const espnByClub = new Map(espn.map((row) => [canonicalTeamName(row.clubName), row]));
  const gaps: Discrepancy[] = [];

  for (const row of standings) {
    const club = canonicalTeamName(row.clubName);
    const other = espnByClub.get(club);
    espnByClub.delete(club);
    if (!other) {
      gaps.push(gap(club, "absent du classement ESPN"));
      continue;
    }
    if (row.played !== other.played || row.points !== other.points) {
      gaps.push(gap(club, `${row.played} matchs et ${row.points} pts dans l'instantané, ${other.played} matchs et ${other.points} pts chez ESPN`));
    }
  }
  for (const club of espnByClub.keys()) gaps.push(gap(club, "absent du classement de l'instantané"));
  return gaps;
}

/**
 * Effectif en base ↔ effectif ESPN, avec l'association de la synchro (`matchRoster`) : numéros différents,
 * joueurs ESPN ayant joué mais inconnus en base, joueurs en base introuvables chez ESPN.
 */
export function compareSquad(
  squad: readonly Pick<PlayerView, "name" | "jerseyNumber">[],
  roster: readonly RosterPlayer[],
): Discrepancy[] {
  const gap = (subject: string, detail: string): Discrepancy => ({ category: "squad", subject, detail });
  const matched = matchRoster(squad, roster);
  const { missing, unmatched } = rosterGaps(squad, roster, matched);

  return [
    ...[...matched].flatMap(([player, source]) =>
      player.jerseyNumber !== null && source.jersey !== null && player.jerseyNumber !== source.jersey
        ? [gap(player.name, `n° ${player.jerseyNumber} en base, n° ${source.jersey} chez ESPN`)]
        : [],
    ),
    ...missing.map((r) => gap(r.displayName, `${r.appearances} match(s) joué(s) selon ESPN, absent de la base`)),
    ...unmatched.map((p) => gap(p.name, "introuvable dans l'effectif ESPN")),
  ];
}

export interface AuditReport {
  generatedAt: Date;
  /** Écarts à signaler, hors écarts connus. */
  discrepancies: readonly Discrepancy[];
  /** Écarts connus retrouvés : rappelés dans le rapport, jamais comptés. */
  acknowledged: readonly KnownDiscrepancy[];
  /** Comparaisons menées : un rapport sans écart dit ainsi ce qu'il a vérifié. */
  checked: readonly string[];
  /** Sources qui n'ont pas répondu : les comparaisons qui en dépendent n'ont pas eu lieu. */
  failures: readonly string[];
}

/** Au-delà, une catégorie est tronquée : une issue GitHub est limitée à 65 536 caractères. */
const MAX_ROWS_PER_CATEGORY = 50;

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

/** Rapport Markdown, prêt à être publié dans une issue GitHub. */
export function formatAuditReport(report: AuditReport): string {
  const { discrepancies, acknowledged, checked, failures } = report;
  const lines = [
    `## Contrôle des données du ${parisMinute(report.generatedAt)} (heure de Paris)`,
    "",
    discrepancies.length === 0 ? "Aucun écart." : `**${discrepancies.length} écart(s).**`,
  ];

  if (failures.length > 0) {
    lines.push("", "### Sources indisponibles", "", ...failures.map((f) => `- ${f}`));
  }
  lines.push("", "### Comparaisons effectuées", "", ...(checked.length > 0 ? checked.map((c) => `- ${c}`) : ["- aucune"]));

  for (const [category, title] of Object.entries(AUDIT_CATEGORIES) as [AuditCategory, string][]) {
    const rows = discrepancies.filter((d) => d.category === category);
    if (rows.length === 0) continue;
    lines.push("", `### ${title} (${rows.length})`, "", "| Sujet | Écart |", "| :--- | :--- |");
    lines.push(...rows.slice(0, MAX_ROWS_PER_CATEGORY).map((d) => `| ${cell(d.subject)} | ${cell(d.detail)} |`));
    if (rows.length > MAX_ROWS_PER_CATEGORY) lines.push("", `… et ${rows.length - MAX_ROWS_PER_CATEGORY} autre(s).`);
  }

  if (acknowledged.length > 0) {
    lines.push("", `### Écarts connus, non signalés (${acknowledged.length})`, "", "| Sujet | Écart | Vérifié le | Raison |", "| :--- | :--- | :--- | :--- |");
    lines.push(...acknowledged.map((k) => `| ${cell(k.subject)} | ${cell(k.detail)} | ${k.verifiedOn} | ${cell(k.reason)} |`));
  }

  if (discrepancies.length > 0) {
    lines.push(
      "",
      "> ESPN est une API publique non documentée : un écart peut venir d'elle (mise à jour plus lente, erreur de saisie).",
      "> Vérifier sur une source officielle avant de corriger la base. Si la base a raison, ajouter l'écart",
      "> à `packages/football-sync/src/known-discrepancies.ts`.",
    );
  }
  return `${lines.join("\n")}\n`;
}
