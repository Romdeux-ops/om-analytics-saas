/**
 * Contrôle quotidien des données : compare la base et les instantanés synchronisés.
 * Fonctions pures : elles reçoivent les données déjà chargées et renvoient des écarts, sans rien corriger.
 * Le chargement et l'écriture du rapport sont dans `data-audit-cli.ts`.
 */
import type { MatchView, SnapshotFixture } from "@om/db";
import { parisMinute } from "./dates";
import { isPlaceholder, kickoffOf } from "./sync-matches";
import { canonicalTeamName } from "./teams";

export const AUDIT_CATEGORIES = {
  dbSnapshot: "Matchs : base ↔ instantané synchronisé",
} as const;

export type AuditCategory = keyof typeof AUDIT_CATEGORIES;

export interface Discrepancy {
  category: AuditCategory;
  /** Ce qui diffère : une affiche. */
  subject: string;
  detail: string;
}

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

export interface AuditReport {
  generatedAt: Date;
  discrepancies: readonly Discrepancy[];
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
  const { discrepancies, checked, failures } = report;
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

  return `${lines.join("\n")}\n`;
}
