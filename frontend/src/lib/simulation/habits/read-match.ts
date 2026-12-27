/** Lecture d'un résumé de match d'ESPN pour l'étude des remplacements. Fonction pure ; l'étude seule s'en sert. */
import { parseMatchSheet, type EspnSheetSide } from "@om/db/match-sheet";
import { placeStarters } from "@/src/lib/lineup/match-sheet";
import type { PlayerPosition } from "@/src/lib/types/lineup";
import { HALF_TIME, LAST_MINUTE } from "./model";
import type { StudiedMatch, StudiedPlayer } from "./estimate";
import type { Role } from "./types";

export interface EspnSummary {
  rosters?: (EspnSheetSide & { team: { id: string; displayName: string } })[];
  keyEvents?: {
    type: { type: string };
    text?: string;
    clock?: { displayValue?: string };
    period?: { number: number };
    scoringPlay?: boolean;
    team?: { id: string };
    participants?: { athlete: { id: string } }[];
  }[];
}

export interface MatchHeader {
  id: string;
  date: string;
  competition: string;
  restDays: number | null;
}

const ROLE: Record<string, Role> = {
  CB: "CB", LB: "FB", RB: "FB", LWB: "FB", RWB: "FB", CDM: "CM", CM: "CM", LM: "AM", RM: "AM", CAM: "AM", LW: "AM", RW: "AM", ST: "ST",
};

/** « 90'+1' » → 91 ; tout ce qui se passe à la pause ou à la reprise → 46. */
function minuteOf(event: NonNullable<EspnSummary["keyEvents"]>[number]): number {
  const [minute, added = 0] = (event.clock?.displayValue ?? "").replaceAll("'", "").split("+").map(Number);
  if (!Number.isFinite(minute) || !event.period) throw new Error("changement ou but sans minute");
  if (event.period.number === 1) return Math.min(minute, 45);
  return Math.min(minute + added, LAST_MINUTE);
}

/**
 * Un match vu par l'une des deux équipes. Lève une erreur si la source se contredit : mieux vaut un match
 * de moins qu'une habitude inventée. `positions` : poste de chaque joueur dans l'effectif, comme dans le simulateur.
 */
export function readStudiedMatch(header: MatchHeader, summary: EspnSummary, teamId: string, positions: ReadonlyMap<string, PlayerPosition>): StudiedMatch {
  const own = summary.rosters?.find((r) => r.team.id === teamId);
  const opponent = summary.rosters?.find((r) => r.team.id !== teamId);
  const sheet = parseMatchSheet(summary.rosters)?.[own?.homeAway ?? "home"];
  if (!own || !opponent || !sheet) throw new Error("feuille de match absente ou incomplète");

  const player = (p: { id: string; name: string; shortName: string; jersey: number | null }, fallback: PlayerPosition): StudiedPlayer => ({
    id: p.id, name: p.name, shortName: p.shortName, jersey: p.jersey, position: positions.get(p.id) ?? fallback, seasonGoals: 0, seasonAssists: 0,
  });
  const starters = placeStarters(sheet).map((s) => ({ ...player(s.player, s.position), startedAs: ROLE[s.role] }));
  const bench = sheet.bench.map((p) => player(p, p.place === "G" ? "GK" : "MID"));

  const goals: StudiedMatch["goals"] = [];
  const changes: StudiedMatch["changes"] = [];
  for (const event of summary.keyEvents ?? []) {
    if (event.scoringPlay) goals.push({ minute: minuteOf(event), own: event.team?.id === teamId });
    if (event.type.type !== "substitution" || event.team?.id !== teamId) continue;
    const [incoming, out] = event.participants ?? [];
    if (!incoming || !out) throw new Error("changement sans entrant ou sans sortant");
    const minute = minuteOf(event);
    changes.push({
      // La source note un changement de la pause « 45' » ou « 46' », en première ou en seconde période.
      minute: minute === 45 || minute === HALF_TIME ? HALF_TIME : minute,
      // L'ordre des faits donne le score exact, même quand un but tombe à la même minute.
      lead: goals.reduce((lead, g) => lead + (g.own ? 1 : -1), 0),
      out: out.athlete.id,
      in: incoming.athlete.id,
      injury: /because of an injury/i.test(event.text ?? ""),
    });
  }
  if (changes.length !== sheet.enteredIds.length) throw new Error("les changements ne correspondent pas à la feuille");
  return { ...header, opponent: opponent.team.displayName, isHome: own.homeAway === "home", starters, bench, changes, goals };
}
