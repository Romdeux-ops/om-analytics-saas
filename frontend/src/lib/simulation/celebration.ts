/**
 * Célébration d'un but de l'OM dans le simulateur : quand la déclencher et quoi afficher.
 * Fonctions pures, sans React : l'animation est dans `GoalCelebration.tsx`.
 */
import { isOmTeam } from "@/src/lib/ui/teams";
import type { SimEvent, SimPlayer, SimulatedMatch, Side } from "./types";

export interface Celebration {
  goalId: string;
  /** Petit titre au-dessus du nom : « But ! », « Doublé », « Triplé · temps additionnel »… */
  kicker: string;
  /** Nom de famille du buteur, ou « OM » s'il est inconnu. */
  headline: string;
  jersey: number | null;
  /** « 67e · OM 2–1 », score de l'OM en premier. */
  detail: string;
  /** But annulé par la VAR à l'instant affiché. */
  refused: boolean;
  /** Phrase lue une seule fois par les lecteurs d'écran. */
  announcement: string;
}

/** Au-delà, l'audit écarte le tifo : les buts s'enchaînent trop vite. */
const MAX_SPEED = 2;
/** Retard toléré entre le but et son affichage, en secondes réelles. Plus tard, le but est déjà passé. */
const MAX_DELAY_SECONDS = 0.5;

export const allowsCelebration = (speed: number): boolean => speed <= MAX_SPEED;

export function omSide(match: SimulatedMatch): Side | null {
  if (isOmTeam(match.input.home.name)) return "home";
  return isOmTeam(match.input.away.name) ? "away" : null;
}

interface PlaybackMoment {
  t: number;
  speed: number;
  /** Position d'où la lecture avance sans saut : un but situé avant n'a pas été vu. */
  playedFrom: number;
}

/** But de l'OM que la lecture vient d'atteindre d'elle-même, à célébrer maintenant ; sinon null. */
export function goalToCelebrate(match: SimulatedMatch, event: SimEvent | undefined, { t, speed, playedFrom }: PlaybackMoment): SimEvent | null {
  if (!event || !allowsCelebration(speed)) return null;
  // Image en retard : l'annulation peut déjà être tombée, c'est toujours le but qu'on célèbre.
  const goal = event.type === "var" ? match.events.find((e) => e.id === event.varTargetId) : event;
  if (goal?.type !== "goal" || !goal.team || goal.team !== omSide(match)) return null;
  const reached = goal.t > playedFrom && goal.t <= t;
  return reached && t - goal.t <= MAX_DELAY_SECONDS * speed ? goal : null;
}

/** Annulation du but par la VAR, si elle a lieu. */
export function overturnOf(match: SimulatedMatch, goal: SimEvent): SimEvent | undefined {
  return match.events.find((e) => e.type === "var" && e.varOverturned && e.varTargetId === goal.id);
}

/** Nom d'affiche : « A. Gouiri » → « Gouiri », « CJ Egan-Riley » → « Egan-Riley ». */
export function posterName(player: Pick<SimPlayer, "name" | "shortName"> | undefined): string | null {
  const short = player?.shortName.trim().replace(/^(?:\p{L}{1,2}\.[\s-]*)+/u, "");
  if (short && short !== player?.name.trim()) return short;
  // Pas d'abréviation exploitable : on retire le prénom du nom complet.
  const words = player?.name.trim().split(/\s+/) ?? [];
  return words.slice(words.length > 1 ? 1 : 0).join(" ") || short || null;
}

const MULTIPLES: Record<number, string> = { 1: "But !", 2: "Doublé", 3: "Triplé", 4: "Quadruplé" };

function minuteOrdinal({ minute, addedTime }: SimEvent): string {
  return `${minute}${minute === 1 ? "re" : "e"}${addedTime ? `+${addedTime}` : ""}`;
}

/** Ce que l'animation affiche pour ce but, à l'instant t (annulé ou non). */
export function celebrationOf(match: SimulatedMatch, goal: SimEvent, t: number): Celebration {
  const side = goal.team as Side;
  const team = match.input[side];
  const opponent = match.input[side === "home" ? "away" : "home"];
  // Uniquement dans l'effectif de l'équipe qui marque : un but contre son camp ne célèbre pas l'adversaire.
  const scorer = [...team.starters, ...team.bench].find((p) => p.id === goal.playerId);
  const name = posterName(scorer);
  const jersey = scorer?.jersey ?? null;

  const overturn = overturnOf(match, goal);
  const refused = overturn !== undefined && overturn.t <= t;

  // Buts validés jusqu'à celui-ci. Il compte tant que la VAR ne l'a pas annulé.
  const upTo = match.events.indexOf(goal);
  const standing = match.events.filter((e, i) => {
    if (e.type !== "goal" || i > upTo) return false;
    return e === goal ? !refused : (overturnOf(match, e)?.t ?? Infinity) > goal.t;
  });
  const ours = standing.filter((e) => e.team === side).length;
  const theirs = standing.length - ours;
  const personal = scorer ? standing.filter((e) => e.team === side && e.playerId === scorer.id).length : 1;

  const minute = minuteOrdinal(goal);
  const multiple = MULTIPLES[personal] ?? `${personal} buts`;
  const late = goal.period === 2 && Boolean(goal.addedTime);
  const author = name ? ` de ${name}` : " de l'OM";
  const opening = refused ? `But${author} refusé par la VAR` : `But${author}${personal > 1 ? `, ${multiple.toLowerCase()}` : ""}`;

  return {
    goalId: goal.id,
    kicker: refused ? "VAR" : late ? `${multiple} · temps additionnel` : multiple,
    headline: name ?? "OM",
    jersey,
    detail: `${minute} · OM ${ours}–${theirs}`,
    refused,
    announcement: `${opening}, ${minute} minute. OM ${ours}, ${opponent.name} ${theirs}.`,
  };
}
