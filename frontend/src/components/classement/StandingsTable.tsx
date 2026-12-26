import { currentSeasonYear } from "@om/db/season";
import { pointAdjustmentsAt } from "@om/db/point-adjustments";
import {
  DiffCell,
  PointsCell,
  RankBadge,
  TeamCell,
  ZoneBar,
  ZONE_META,
} from "@/src/components/classement/standing-cells";
import { DataFreshness } from "@/src/components/ui/DataFreshness";
import type { CompetitionId } from "@/src/lib/types/competition";
import { fullTeamName, shortTeamName } from "@/src/lib/ui/teams";
import { cn } from "@/src/lib/ui/cn";
import type { StandingRow, StandingZone } from "@/src/lib/types/standing";

/**
 * Sous 640 px, seules les colonnes J, Diff et Pts restent (comme sur la carte
 * de la Une) ; les colonnes de détail portent DETAIL_CELL.
 */
const ROW_GRID =
  "grid grid-cols-[0.375rem_2rem_minmax(0,1fr)_2rem_2.5rem_2.75rem] items-center gap-x-2 sm:min-w-[36rem] sm:grid-cols-[0.375rem_2.5rem_minmax(10rem,1fr)_2.25rem_2.25rem_2.25rem_2.25rem_2.5rem_2.5rem_3rem_3.5rem]";
const DETAIL_CELL = "hidden sm:block";

function StandingLine({ row, zoneStart }: { row: StandingRow; zoneStart: boolean }) {
  const diff = row.goalsFor - row.goalsAgainst;
  return (
    <li
      className={cn(
        ROW_GRID,
        "pr-3 transition-colors duration-100",
        zoneStart ? "border-t-[3px] border-ink" : "border-t border-ink/15",
        row.isOm ? "om-highlight" : "hover:bg-ink hover:text-paper",
      )}
    >
      <ZoneBar zone={row.zone} />
      <span className="py-2.5">
        <RankBadge rank={row.rank} />
      </span>
      <TeamCell
        clubName={row.clubName}
        isOm={row.isOm}
        label={
          <>
            <span className="sm:hidden">{shortTeamName(row.clubName)}</span>
            <span className="hidden sm:inline">{fullTeamName(row.clubName)}</span>
          </>
        }
      />
      <span className="text-center text-xs tabular">{row.played}</span>
      <span className={cn(DETAIL_CELL, "text-center text-xs tabular")}>{row.won}</span>
      <span className={cn(DETAIL_CELL, "text-center text-xs tabular")}>{row.drawn}</span>
      <span className={cn(DETAIL_CELL, "text-center text-xs tabular")}>{row.lost}</span>
      <span className={cn(DETAIL_CELL, "text-center text-xs tabular opacity-70")}>{row.goalsFor}</span>
      <span className={cn(DETAIL_CELL, "text-center text-xs tabular opacity-70")}>{row.goalsAgainst}</span>
      <DiffCell diff={diff} />
      <PointsCell points={row.points} />
    </li>
  );
}

/** Légende des zones présentes dans le classement, dans l'ordre de première apparition. */
function ZoneLegend({ standings }: { standings: readonly StandingRow[] }) {
  const zones: StandingZone[] = [];
  for (const row of standings) {
    if (row.zone && !zones.includes(row.zone)) zones.push(row.zone);
  }
  if (zones.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {zones.map((zone) => (
        <span key={zone} className="label flex items-center gap-2 text-ink/70">
          <ZoneBar zone={zone} className="h-3.5" />
          {ZONE_META[zone].label}
        </span>
      ))}
    </div>
  );
}

/** Pourquoi un total ne correspond pas aux victoires et aux nuls. */
function PointAdjustmentNotes() {
  return pointAdjustmentsAt(currentSeasonYear(), new Date()).map(({ club, points, authority, effectiveOn, sourceUrl }) => {
    const count = Math.abs(points);
    const day = new Date(effectiveOn).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    return (
      <p key={`${club}-${effectiveOn}`} className="label mt-3 text-ink/70">
        {shortTeamName(club)} : {count} point{count > 1 ? "s" : ""} {points < 0 ? "retiré" : "rendu"}
        {count > 1 ? "s" : ""} par la {authority} le {day} ·{" "}
        <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="border-b border-ink hover:border-accent">
          Source
        </a>
      </p>
    );
  });
}

interface StandingsTableProps {
  standings: readonly StandingRow[];
  title: string;
  season: string;
  badgeLabel: string;
  competition: CompetitionId;
}

export function StandingsTable({ standings, title, season, badgeLabel, competition }: StandingsTableProps) {
  return (
    <section className="flex flex-col">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="display text-4xl text-ink md:text-6xl">
          {title} <span className="text-accent-text">{season}</span>
        </h2>
        <span className="label border border-ink bg-ink px-2 py-1 text-paper">{badgeLabel}</span>
      </div>

      <div className="no-scrollbar overflow-x-auto border-t-[6px] border-ink">
        <div className={cn(ROW_GRID, "label border-b border-ink py-2 pr-3 text-ink/60")}>
          <span />
          <span className="text-right">#</span>
          <span>Club</span>
          <span className="text-center">J</span>
          <span className={cn(DETAIL_CELL, "text-center")}>G</span>
          <span className={cn(DETAIL_CELL, "text-center")}>N</span>
          <span className={cn(DETAIL_CELL, "text-center")}>P</span>
          <span className={cn(DETAIL_CELL, "text-center")}>BP</span>
          <span className={cn(DETAIL_CELL, "text-center")}>BC</span>
          <span className="text-center">Diff</span>
          <span className="text-right">Pts</span>
        </div>

        <ul className="border-b border-ink">
          {standings.map((row, i) => (
            <StandingLine
              key={row.clubName}
              row={row}
              zoneStart={i > 0 && row.zone !== standings[i - 1].zone}
            />
          ))}
        </ul>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <ZoneLegend standings={standings} />
        <p className="label text-ink/50">{standings.length} clubs</p>
      </div>
      {competition === "ligue1" && <PointAdjustmentNotes />}
      <DataFreshness competitions={[competition]} className="mt-3" />
    </section>
  );
}
