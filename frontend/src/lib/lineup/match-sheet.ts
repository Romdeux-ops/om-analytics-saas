/**
 * Feuille de match d'ESPN : lecture, placement sur le terrain, conversion en composition.
 * Fonctions pures : la lecture réseau est dans `lib/data/match-sheets.ts`.
 */
import type { Side } from "@/src/lib/preview/season-stats";
import type { LineupOrigin, LineupSlot, PlayerPosition, ProbableLineup, RosterPlayer } from "@/src/lib/types/lineup";

interface EspnSheetEntry {
  starter?: boolean;
  subbedIn?: boolean;
  jersey?: string;
  athlete?: { id?: string; displayName?: string; shortName?: string };
  position?: { abbreviation?: string };
}

export interface EspnSheetSide {
  homeAway: Side;
  formation?: string;
  roster?: EspnSheetEntry[];
}

export interface SheetPlayer {
  id: string;
  name: string;
  shortName: string;
  jersey: number | null;
  /** Poste ESPN : « CD-L », « AM », « F »… « SUB » sur le banc. */
  place: string;
}

export interface SheetSide {
  /** Schéma annoncé par la source, ex. « 3-4-2-1 ». */
  formation: string;
  starters: SheetPlayer[];
  bench: SheetPlayer[];
  /** Remplaçants entrés en jeu, à l'instant de la lecture. */
  enteredIds: string[];
}

export type MatchSheet = Record<Side, SheetSide>;

function readSide(side: EspnSheetSide | undefined): SheetSide | null {
  const entries = (side?.roster ?? []).flatMap((entry) => {
    const { id, displayName, shortName } = entry.athlete ?? {};
    if (!id || !displayName) return [];
    const jersey = Number(entry.jersey);
    const player: SheetPlayer = {
      id,
      name: displayName,
      shortName: shortName ?? displayName,
      jersey: entry.jersey && Number.isFinite(jersey) ? jersey : null,
      place: entry.position?.abbreviation ?? "",
    };
    return [{ player, starter: entry.starter === true, entered: entry.subbedIn === true }];
  });
  const starters = entries.filter((e) => e.starter).map((e) => e.player);
  const bench = entries.filter((e) => !e.starter);
  if (!side?.formation || starters.length !== 11) return null;
  return {
    formation: side.formation,
    starters,
    bench: bench.map((e) => e.player),
    enteredIds: bench.filter((e) => e.entered).map((e) => e.player.id),
  };
}

/** Feuille complète (deux onze et deux schémas), ou null tant qu'elle n'est pas publiée. */
export function parseMatchSheet(rosters: readonly EspnSheetSide[] | undefined): MatchSheet | null {
  const home = readSide(rosters?.find((r) => r.homeAway === "home"));
  const away = readSide(rosters?.find((r) => r.homeAway === "away"));
  return home && away ? { home, away } : null;
}

// ---------------------------------------------------------------------------
// Placement sur le terrain
// ---------------------------------------------------------------------------

/** Profondeur d'un poste, de la défense à l'attaque. */
const DEPTH: Record<string, number> = { CD: 1, LB: 1, RB: 1, SW: 2, DM: 2, CM: 3, LM: 3, RM: 3, AM: 4, CF: 5, F: 6, LF: 6, RF: 6 };
const LINE_X: Record<number, number[]> = { 1: [50], 2: [34, 66], 3: [22, 50, 78], 4: [14, 38, 62, 86], 5: [10, 30, 50, 70, 90] };

const baseOf = (place: string) => place.split("-")[0];
/** De gauche (-2) à droite (2), vu par l'équipe. */
function sideOf(place: string): number {
  if (/^L[BMF]$/.test(place)) return -2;
  if (/^R[BMF]$/.test(place)) return 2;
  return place.endsWith("-L") ? -1 : place.endsWith("-R") ? 1 : 0;
}

/** Sigle affiché. ESPN nomme « LM » aussi bien un milieu gauche qu'un relayeur : la ligne tranche. */
function roleOf(place: string, line: SheetPlayer[], lineIndex: number, sizes: readonly number[]): string {
  const base = baseOf(place);
  const isBack = lineIndex === 0;
  const isFront = lineIndex === sizes.length - 1;
  // Deux milieux juste devant la défense : un double pivot.
  const isPivot = lineIndex === 1 && line.length === 2;
  if (base === "CD") return "CB";
  if (base === "LB" || base === "RB") return line.length === 5 ? `${base[0]}WB` : base;
  if (isBack) return "CB";
  if (base === "SW" || base === "DM") return "CDM";
  if (base === "LM" || base === "RM") {
    if (isPivot) return "CDM";
    if (line.length <= 3) return "CM";
    return sizes[0] === 3 ? `${base[0]}WB` : base;
  }
  if (base === "CM") return isPivot ? "CDM" : "CM";
  if (base === "F") return "ST";
  if (isFront && line.length <= 2) return "ST";
  if (sideOf(place) === 0) return "CAM";
  if (line.length === 2) return "CAM";
  return sideOf(place) < 0 ? "LW" : "RW";
}

interface PlacedPlayer {
  player: SheetPlayer;
  role: string;
  position: PlayerPosition;
  x: number;
  y: number;
}

/**
 * Place les onze titulaires d'après le schéma (« 4-2-3-1 ») et le poste de chacun : les joueurs sont
 * rangés de la défense à l'attaque, coupés en lignes, puis ordonnés de gauche à droite.
 */
export function placeStarters({ formation, starters }: Pick<SheetSide, "formation" | "starters">): PlacedPlayer[] {
  const keeper = starters.find((p) => p.place === "G") ?? starters[0];
  const outfield = starters
    .filter((p) => p !== keeper)
    .sort((a, b) => (DEPTH[baseOf(a.place)] ?? 3) - (DEPTH[baseOf(b.place)] ?? 3));

  const announced = formation.split("-").map(Number);
  const isUsable = announced.length > 1 && announced.every((n) => n in LINE_X) && announced.reduce((a, b) => a + b, 0) === outfield.length;
  const sizes = isUsable ? announced : [4, 3, 3];

  const placed: PlacedPlayer[] = [{ player: keeper, role: "GK", position: "GK", x: 50, y: 5 }];
  let from = 0;
  sizes.forEach((size, i) => {
    const line = outfield.slice(from, from + size).sort((a, b) => sideOf(a.place) - sideOf(b.place));
    from += size;
    const isBack = i === 0;
    const isFront = i === sizes.length - 1;
    line.forEach((player, k) => {
      placed.push({
        player,
        role: roleOf(player.place, line, i, sizes),
        position: isBack ? "DEF" : isFront ? "FWD" : "MID",
        x: LINE_X[size][k],
        y: Math.round(22 + (i * 58) / (sizes.length - 1)),
      });
    });
  });
  return placed;
}

// ---------------------------------------------------------------------------
// Conversion en composition
// ---------------------------------------------------------------------------

/** Joueur absent de l'effectif connu (club amateur, départ) : seule la feuille de match le décrit. */
function sheetOnlyPlayer(player: SheetPlayer, position: PlayerPosition): RosterPlayer {
  return {
    id: player.id,
    displayName: player.name,
    shortName: player.shortName,
    jersey: player.jersey,
    position,
    positionLabel: "",
    age: 0,
    nationality: "",
    headshotUrl: null,
    appearances: 0,
    subIns: 0,
    starts: 0,
    goals: 0,
    assists: 0,
    saves: 0,
    isInjured: false,
  };
}

function toLineup(side: SheetSide, squad: readonly RosterPlayer[], origin: LineupOrigin): ProbableLineup {
  const known = new Map(squad.map((p) => [p.id, p]));
  const resolve = (player: SheetPlayer, position: PlayerPosition): RosterPlayer => {
    const member = known.get(player.id);
    if (!member) return sheetOnlyPlayer(player, position);
    // En Coupe et en Europe, les numéros d'un soir ne sont pas ceux de la saison : seule la feuille du match les fixe.
    return origin === "official" ? { ...member, jersey: player.jersey ?? member.jersey } : member;
  };
  return {
    origin,
    formation: side.formation,
    starters: placeStarters(side).map(({ player, position, role, x, y }) => ({ player: resolve(player, position), role, x, y })),
    substitutes: side.bench.map((player) => resolve(player, "MID")),
    allSquadPlayers: [...squad],
  };
}

export function officialLineup(side: SheetSide, squad: readonly RosterPlayer[]): ProbableLineup {
  return { ...toLineup(side, squad, "official"), enteredIds: side.enteredIds };
}

/**
 * Onze probable : le dernier onze aligné, dans la même compétition. Mesuré sur les 14 premières
 * journées de Ligue 1 2026-2027, il retrouve 8,7 titulaires sur 11, contre 7,7 pour les onze
 * joueurs les plus titularisés (`scripts/measure-lineups.ts`). Un joueur blessé ou parti laisse sa place au plus utilisé de sa ligne.
 */
export function lineupFromLastMatch(side: SheetSide, squad: readonly RosterPlayer[]): ProbableLineup {
  const lineup = toLineup(side, squad, "last-match");
  // Effectif introuvable : rien ne permet de dire qui est parti ou blessé.
  if (squad.length === 0) return lineup;

  const available = new Map(squad.filter((p) => !p.isInjured).map((p) => [p.id, p]));
  const used = new Set(lineup.starters.map((s) => s.player.id));
  const reserves = [...available.values()].filter((p) => !used.has(p.id)).sort((a, b) => b.starts - a.starts);
  const starters = lineup.starters.map((slot): LineupSlot => {
    if (available.has(slot.player.id)) return slot;
    const index = reserves.findIndex((p) => p.position === slot.player.position);
    return index === -1 ? slot : { ...slot, player: reserves.splice(index, 1)[0] };
  });
  const starting = new Set(starters.map((s) => s.player.id));
  return {
    ...lineup,
    starters,
    substitutes: lineup.substitutes.filter((p) => available.has(p.id) && !starting.has(p.id)),
    unavailable: squad.filter((p) => p.isInjured).map((player) => ({ player, reason: "injured" as const })),
  };
}
