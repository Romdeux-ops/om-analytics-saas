/**
 * Feuille de match d'ESPN : lecture, temps de jeu, absents. Fonctions pures, partagées par le site (affichage)
 * et par la synchro (archivage) ; chacun garde sa propre lecture réseau.
 */
import type { SheetAppearance } from "./schema/football";

export type SheetTeamSide = "home" | "away";

interface EspnSheetPlay {
  clock?: { displayValue?: string };
  substitution?: boolean;
  redCard?: boolean;
}

export interface EspnSheetEntry {
  starter?: boolean;
  subbedIn?: boolean;
  subbedOut?: boolean;
  jersey?: string;
  athlete?: { id?: string; displayName?: string; shortName?: string };
  position?: { abbreviation?: string };
  /** Faits de match du joueur, dans l'ordre : changements, cartons, buts. */
  plays?: EspnSheetPlay[];
  stats?: { name: string; value?: number }[];
}

export interface EspnSheetSide {
  homeAway: SheetTeamSide;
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

export type MatchSheet = Record<SheetTeamSide, SheetSide>;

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
// Temps de jeu
// ---------------------------------------------------------------------------

/** Temps réglementaire : le temps additionnel ne compte pas, il n'est pas publié joueur par joueur. */
const FULL_TIME = 90;

/** « 90'+2' » → 90. */
function minuteOf(play: EspnSheetPlay, name: string): number {
  const minute = parseInt(play.clock?.displayValue ?? "", 10);
  if (!Number.isFinite(minute)) throw new Error(`${name} : changement ou expulsion sans minute`);
  return Math.min(minute, FULL_TIME);
}

function minutesPlayed(entry: EspnSheetEntry, name: string): number {
  const entered = entry.subbedIn === true;
  if (!entry.starter && !entered) return 0;
  const changes = (entry.plays ?? []).filter((p) => p.substitution);
  if (changes.length !== Number(entered) + Number(entry.subbedOut === true)) {
    throw new Error(`${name} : les changements ne correspondent pas à la feuille`);
  }
  const from = entered ? minuteOf(changes[0], name) : 0;
  const sentOff = (entry.plays ?? []).find((p) => p.redCard);
  if (!sentOff && entry.stats?.some((s) => s.name === "redCards" && s.value)) throw new Error(`${name} : expulsion sans minute`);
  const exits = [entry.subbedOut ? changes.at(-1) : undefined, sentOff].flatMap((p) => (p ? [minuteOf(p, name)] : []));
  // Un joueur entré dans le temps additionnel a joué : une minute au moins.
  return Math.max(1, Math.min(FULL_TIME, ...exits) - from);
}

/**
 * Temps de jeu et buts de chaque joueur de la feuille d'un match terminé, banc compris (0 minute).
 * Lève une erreur si la source se contredit : mieux vaut un match manquant qu'un temps de jeu inventé.
 */
export function sheetAppearances(side: EspnSheetSide): SheetAppearance[] {
  return (side.roster ?? []).map((entry) => {
    const { id, displayName: name } = entry.athlete ?? {};
    if (!id || !name) throw new Error("joueur sans identifiant ou sans nom");
    const minutes = minutesPlayed(entry, name);
    // Les buts contre son camp sont comptés à part par la source : ils n'en font pas partie.
    const goals = entry.stats?.find((s) => s.name === "totalGoals")?.value;
    if (minutes > 0 && goals === undefined) throw new Error(`${name} : nombre de buts absent`);
    return { id, name, starter: entry.starter === true, minutes, goals: goals ?? 0 };
  });
}

// ---------------------------------------------------------------------------
// Absents
// ---------------------------------------------------------------------------

/** Joueur déjà utilisé cette saison et qui n'est pas sur la feuille. Elle ne dit pas pourquoi. */
export interface SheetAbsence {
  id: string;
  name: string;
  /** Avant ce match, dans la même compétition. */
  minutes: number;
  goals: number;
}

export interface SheetAbsences {
  /** Du plus utilisé au moins utilisé. */
  players: SheetAbsence[];
  /** Part, entre 0 et 1, des minutes jouées par l'équipe avant ce match. null : aucune minute connue. */
  minutesShare: number | null;
  /** Part des buts marqués par les joueurs de l'équipe avant ce match. null : aucun but. */
  goalsShare: number | null;
}

/**
 * Qui manque sur la feuille (titulaires et banc), d'après les matchs PRÉCÉDENTS de la même équipe.
 * `previous` doit les contenir tous : à l'appelant de s'en assurer, sinon les parts sont fausses.
 */
export function absencesFrom(listedIds: ReadonlySet<string>, previous: readonly (readonly SheetAppearance[])[]): SheetAbsences {
  const season = new Map<string, SheetAbsence>();
  for (const { id, name, minutes, goals } of previous.flat()) {
    const known = season.get(id);
    season.set(id, { id, name, minutes: (known?.minutes ?? 0) + minutes, goals: (known?.goals ?? 0) + goals });
  }
  const used = [...season.values()].filter((p) => p.minutes > 0);
  const players = used.filter((p) => !listedIds.has(p.id)).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  const share = (key: "minutes" | "goals") => {
    const sum = (list: readonly SheetAbsence[]) => list.reduce((total, p) => total + p[key], 0);
    return sum(used) > 0 ? sum(players) / sum(used) : null;
  };
  return { players, minutesShare: share("minutes"), goalsShare: share("goals") };
}
