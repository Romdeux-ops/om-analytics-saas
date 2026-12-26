/** Composition saisie par la rédaction : effectif de départ et liste de noms. Fonctions pures. */
import type { PlayerView } from "@om/db";
import { FORMATION_SLOTS } from "@/src/lib/data/lineup";
import { squadOf, STARTERS } from "@/src/lib/lineup/edit";
import { normalizePlayerName } from "@/src/lib/predictions/rateable";
import type { Formation, LineupSlot, MatchLineups, PlayerPosition, ProbableLineup, RosterPlayer } from "@/src/lib/types/lineup";

const DEFAULT_FORMATION: Formation = "4-3-3";
/** Joueur connu par sa seule saisie : l'identifiant est tiré du nom. */
const TYPED_PREFIX = "staff-";

/** « Pierre-Emile Højbjerg » → « P. Højbjerg ». */
function shortNameOf(name: string): string {
  const [first, ...rest] = name.split(" ");
  return rest.length > 0 ? `${first[0]}. ${rest.join(" ")}` : name;
}

/** Joueurs de la page Effectif, proposés à la rédaction. */
export const rosterFromSquad = (squad: readonly PlayerView[]): RosterPlayer[] =>
  squad.map(({ id, name, jerseyNumber, position, positionLabel }) => ({
    id, displayName: name, shortName: shortNameOf(name), jersey: jerseyNumber, position, positionLabel,
  }));

/** Aucun onze connu : rien à montrer au lecteur, mais la rédaction peut en saisir un. */
export const emptyLineup = (squad: RosterPlayer[] = []): ProbableLineup => ({
  formation: DEFAULT_FORMATION,
  starters: [],
  substitutes: [],
  allSquadPlayers: squad,
});

/** Les deux onze sont connus : le simulateur peut nommer les joueurs des deux équipes. */
export const areComplete = ({ home, away }: MatchLineups): boolean =>
  home.starters.length === STARTERS && away.starters.length === STARTERS;

/** Postes à remplir, dans l'ordre de la saisie. */
export const slotsOf = (formation: string) => FORMATION_SLOTS[formation as Formation] ?? FORMATION_SLOTS[DEFAULT_FORMATION];

/** La composition en texte, telle qu'elle se saisit : pour corriger un nom sans tout retaper. */
export const namesOf = ({ starters, substitutes }: ProbableLineup): string =>
  [...starters.map((s) => s.player), ...substitutes].map((p) => (p.jersey === null ? p.displayName : `${p.jersey} ${p.displayName}`)).join("\n");

/** Un nom par ligne, ou séparés comme dans la presse : « 1. De Lange - Weah, Aguerd (cap.) ». */
function readNames(text: string): { name: string; jersey: number | null }[] {
  return text
    .replace(/\([^)]*\)/g, "")
    .replace(/(\d)\s*[-–—.]\s*/g, "$1 ")
    .split(/[\n,;]|\s[-–—]\s/)
    .flatMap((entry) => {
      const [, number, rest] = entry.trim().match(/^(?:(\d{1,2})\s+)?(.*)$/) ?? [];
      const name = rest?.replace(/\s+/g, " ").trim();
      return name ? [{ name, jersey: number ? Number(number) : null }] : [];
    });
}

/** Le joueur connu qui porte ce nom complet, ou ce seul nom de famille s'il n'y en a qu'un. */
function findPlayer(name: string, known: readonly RosterPlayer[]): RosterPlayer | undefined {
  const key = normalizePlayerName(name);
  const exact = known.find((p) => normalizePlayerName(p.displayName) === key);
  if (exact) return exact;
  const surname = ` ${key.replace(/^[a-z]\. ?/, "")}`;
  const namesakes = known.filter((p) => normalizePlayerName(p.displayName).endsWith(surname));
  return namesakes.length === 1 ? namesakes[0] : undefined;
}

export type TypedLineup =
  | { ok: true; lineup: ProbableLineup; /** Noms absents d'un effectif connu : faute de frappe, ou nouveau joueur. */ unknown: string[] }
  | { ok: false; error: string };

/**
 * Les onze premiers dans l'ordre des postes du schéma, puis le banc. Un joueur déjà connu garde son identifiant,
 * donc ses notes. Chez un adversaire, rien ne dit le poste d'un remplaçant : le premier est tenu pour le gardien.
 */
export function lineupFromNames(text: string, lineup: ProbableLineup): TypedLineup {
  const known = squadOf(lineup);
  const hasSquad = known.some((p) => !p.id.startsWith(TYPED_PREFIX));
  const slots = slotsOf(lineup.formation);
  const players = new Map<string, RosterPlayer>();
  const unknown: string[] = [];
  for (const { name, jersey } of readNames(text)) {
    const member = findPlayer(name, known);
    // L'identifiant sert de clé aux notes, limitée à 64 caractères en base.
    const id = member?.id ?? `${TYPED_PREFIX}${normalizePlayerName(name).replace(/ /g, "-")}`.slice(0, 64);
    if (players.has(id)) continue;
    if (lineup.unavailable?.some((u) => u.player.id === id)) {
      return { ok: false, error: `${member?.displayName ?? name} est déclaré absent : rétablis-le d'abord.` };
    }
    const place = players.size;
    const guessed: PlayerPosition = slots[place]?.position ?? (place === STARTERS ? "GK" : "MID");
    const player = member ?? { id, displayName: name, shortName: shortNameOf(name), jersey: null, position: guessed, positionLabel: "" };
    if (!member && hasSquad) unknown.push(name);
    players.set(id, {
      ...player,
      jersey: jersey ?? player.jersey,
      position: id.startsWith(TYPED_PREFIX) ? guessed : player.position,
    });
  }
  const list = [...players.values()];
  if (list.length < STARTERS) {
    return { ok: false, error: `Il faut onze noms différents : ${list.length} reconnu${list.length > 1 ? "s" : ""}.` };
  }
  const starters = slots.map(({ role, x, y }, i): LineupSlot => ({ player: list[i], role, x, y }));
  return { ok: true, lineup: { ...lineup, starters, substitutes: list.slice(STARTERS) }, unknown };
}
