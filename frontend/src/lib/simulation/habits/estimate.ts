/**
 * Des matchs réels aux habitudes d'un entraîneur. Fonctions pures, utilisées par l'étude seulement.
 *
 * Méthode. Chaque effet est un indice « observé / attendu », ramené vers 1 comme si quelques cas moyens (`PRIORS`)
 * s'ajoutaient aux cas réels : (observé + n) / (attendu + n). Avec un cas ou deux, l'indice reste
 * proche de 1 ; avec dix, il suit les faits. « Attendu » tient compte de qui était sur le terrain, de qui
 * était sur le banc, du temps passé à chaque score, et des autres indices (d'où les passes successives).
 */
import type { SimPlayer } from "../types";
import { DEFAULT_ROLE, enterWeight, HALF_TIME, isTooSoon, LAST_MINUTE, leaveWeight, moveOf, openingProbability, periodOf, phaseOf, roleOf, scoreState, stakeOf, usedKey, type Moment } from "./model";
import { MAX_CHANGES, MAX_WINDOWS } from "../substitutions";
import { MOVES, PERIODS, PHASES, ROLES, SCORE_STATES, STAKES, WINDOWS_USED, type CoachHabits, type Index, type PlayerHabit, type Role } from "./types";

export interface StudiedPlayer extends SimPlayer {
  /** Rôle tenu ce jour-là par un titulaire. */
  startedAs?: Role;
}

export interface StudiedChange {
  /** 46 : mi-temps ou reprise. 91 : 90+1. */
  minute: number;
  lead: number;
  out: string;
  in: string;
  /** La source précise « because of an injury ». */
  injury: boolean;
}

export interface StudiedMatch {
  id: string;
  date: string;
  competition: string;
  opponent: string;
  isHome: boolean;
  /** Jours depuis le match précédent, toutes compétitions ; null pour le premier. */
  restDays: number | null;
  starters: StudiedPlayer[];
  bench: StudiedPlayer[];
  changes: StudiedChange[];
  /** Buts dans l'ordre, vus de l'équipe étudiée. */
  goals: { minute: number; own: boolean }[];
}

export interface Priors {
  timing: number;
  leaves: number;
  /** Ce que le score change à la tendance de chaque joueur. */
  leavesByStake: number;
  enters: number;
}
/** Cas moyens ajoutés à chaque indice, par famille. Choisis par validation croisée (tableau en fin d'étude). */
export const PRIORS: Priors = { timing: 2, leaves: 3, leavesByStake: 3, enters: 1 };
const PASSES = 12;
/** En dessous, ni duo ni rôle déduit : ce serait bâtir une habitude sur un ou deux cas. */
const MIN_CASES = 3;

export const leadBefore = (match: StudiedMatch, minute: number) =>
  match.goals.reduce((lead, g) => (g.minute < minute ? lead + (g.own ? 1 : -1) : lead), 0);

/** Changements regroupés par arrêt de jeu : deux minutes voisines sont le même arrêt. */
export function windowsOf(changes: readonly StudiedChange[]): StudiedChange[][] {
  const windows: StudiedChange[][] = [];
  for (const change of changes) {
    const last = windows.at(-1);
    if (last && change.minute - last.at(-1)!.minute <= 1) last.push(change);
    else windows.push([change]);
  }
  return windows;
}

/** Une minute où un changement était possible, et ce qui s'est passé. */
export interface Tick extends Moment {
  opened: boolean;
}

function minGapOf(matches: readonly StudiedMatch[]): CoachHabits["timing"]["minGap"] {
  const gaps = matches.flatMap((m) => windowsOf(m.changes).map((w, i, all) => (i === 0 ? Infinity : w[0].minute - all[i - 1][0].minute))).filter(Number.isFinite);
  return { minutes: gaps.length >= MIN_CASES ? Math.min(...gaps) : 2, cases: gaps.length };
}

export function ticksOf(match: StudiedMatch, timing: Pick<CoachHabits["timing"], "minGap">): Tick[] {
  const ticks: Tick[] = [];
  const windows = windowsOf(match.changes);
  let used = 0;
  let made = 0;
  let last: number | null = null;
  for (const w of windows.filter((w) => w[0].minute < HALF_TIME)) {
    used += 1;
    made += w.length;
  }
  for (let minute = HALF_TIME; minute <= LAST_MINUTE; minute++) {
    if (made >= MAX_CHANGES || (used >= MAX_WINDOWS && minute !== HALF_TIME)) break;
    const window = windows.find((w) => w[0].minute === minute);
    if (!window && isTooSoon(timing, minute, last)) continue;
    ticks.push({ minute, lead: window?.[0].lead ?? leadBefore(match, minute), isHome: match.isHome, windowsUsed: used, opened: !!window });
    if (!window) continue;
    last = minute;
    made += window.length;
    if (minute !== HALF_TIME) used += 1;
  }
  return ticks;
}

/** Un choix : qui pouvait sortir, qui pouvait entrer, qui l'a fait. */
export interface Choice {
  lead: number;
  onPitch: StudiedPlayer[];
  bench: StudiedPlayer[];
  out: StudiedPlayer;
  incoming: StudiedPlayer;
  /** Sortie sur blessure : elle ne dit rien de qui l'entraîneur aime sortir. */
  forced: boolean;
}

export function choicesOf(match: StudiedMatch): Choice[] {
  let onPitch = match.starters.filter((p) => p.position !== "GK");
  let bench = match.bench.filter((p) => p.position !== "GK");
  return match.changes.flatMap((change): Choice[] => {
    const out = onPitch.find((p) => p.id === change.out);
    const incoming = bench.find((p) => p.id === change.in);
    const choice = out && incoming && { lead: change.lead, onPitch, bench, out, incoming, forced: change.injury };
    onPitch = onPitch.filter((p) => p.id !== change.out);
    bench = bench.filter((p) => p.id !== change.in);
    // Un entrant qui ressort (blessure) n'a pas d'équivalent dans le simulateur : il est écarté.
    return choice ? [choice] : [];
  });
}

/** La valeur la plus fréquente ; `tieBreak` départage les ex æquo. */
function mostFrequent<T>(items: readonly T[], tieBreak: readonly T[] = []): T | undefined {
  const count = (list: readonly T[], value: T) => list.filter((item) => item === value).length;
  return [...new Set(items)].sort((a, b) => count(items, b) - count(items, a) || count(tieBreak, b) - count(tieBreak, a))[0];
}

/** Rôle le plus souvent tenu au coup d'envoi ; à défaut celui des joueurs remplacés, puis le poste de l'effectif. */
function playerRoles(matches: readonly StudiedMatch[]): Record<string, PlayerHabit> {
  const started = new Map<string, Role[]>();
  const replaced = new Map<string, Role[]>();
  const seen = new Map<string, StudiedPlayer>();
  const add = (map: Map<string, Role[]>, id: string, role: Role | undefined) => role && map.set(id, [...(map.get(id) ?? []), role]);
  for (const match of matches) {
    const today = new Map(match.starters.map((p) => [p.id, p.startedAs]));
    for (const p of [...match.starters, ...match.bench]) if (p.position !== "GK") seen.set(p.id, p);
    for (const p of match.starters) if (p.position !== "GK") add(started, p.id, p.startedAs);
    for (const c of match.changes) add(replaced, c.in, today.get(c.out));
  }
  const players: Record<string, PlayerHabit> = {};
  for (const [id, { shortName: name, position }] of seen) {
    const stoodInFor = replaced.get(id) ?? [];
    const role = mostFrequent(started.get(id) ?? [], stoodInFor) ?? (stoodInFor.length >= MIN_CASES ? mostFrequent(stoodInFor) : undefined);
    if (position !== "GK") players[id] = { name, role: role ?? DEFAULT_ROLE[position], leaves: one(), leavesByStake: record(STAKES, one), enters: one() };
  }
  return players;
}

const one = (): Index => ({ index: 1, cases: 0 });
const record = <K extends string, V>(keys: readonly K[], value: (key: K) => V) => Object.fromEntries(keys.map((k) => [k, value(k)])) as Record<K, V>;

/** Compteur « observé / attendu » d'un ensemble d'indices. */
class Tally {
  private readonly cells = new Map<Index, { observed: number; expected: number }>();
  add(target: Index | undefined, observed: number, expected: number) {
    if (!target) return;
    const cell = this.cells.get(target) ?? { observed: 0, expected: 0 };
    this.cells.set(target, { observed: cell.observed + observed, expected: cell.expected + expected });
  }
  /** `expected` a été calculé avec l'indice actuel : on l'en retire avant de le recalculer. */
  apply(prior: number) {
    for (const [target, { observed, expected }] of this.cells) {
      target.index = (observed + prior) / (expected / target.index + prior);
      target.cases = observed;
    }
  }
}

function estimateTiming(matches: readonly StudiedMatch[], opponents: readonly StudiedMatch[], prior: number): CoachHabits["timing"] {
  const minGap = minGapOf(matches);
  const ticks = matches.flatMap((m) => ticksOf(m, { minGap }));
  const everyone = [...matches, ...opponents];
  const injured = everyone.filter((m) => m.changes.some((c) => c.minute < HALF_TIME)).length;
  const timing: CoachHabits["timing"] = {
    firstHalfInjury: { probability: injured / everyone.length, cases: injured, teamMatches: everyone.length },
    minGap,
    openings: record(PERIODS, (period) => {
      const inPeriod = ticks.filter((t) => periodOf(t.minute) === period);
      const cases = inPeriod.filter((t) => t.opened).length;
      return { perMinute: cases / Math.max(1, inPeriod.length), cases };
    }),
    byScore: record(SCORE_STATES, () => record(PHASES, one)),
    byVenue: { home: one(), away: one() },
    byWindowsUsed: record(WINDOWS_USED, () => record(PERIODS, one)),
  };
  for (let pass = 0; pass < PASSES; pass++) {
    const score = new Tally();
    for (const t of ticks) score.add(timing.byScore[scoreState(t.lead)][phaseOf(t.minute)], Number(t.opened), openingProbability(timing, t));
    score.apply(prior);
    const used = new Tally();
    for (const t of ticks) used.add(timing.byWindowsUsed[usedKey(t.windowsUsed)][periodOf(t.minute)], Number(t.opened), openingProbability(timing, t));
    used.apply(prior);
    const venue = new Tally();
    for (const t of ticks) venue.add(timing.byVenue[t.isHome ? "home" : "away"], Number(t.opened), openingProbability(timing, t));
    venue.apply(prior);
    // Les indices tournent autour de 1 : le niveau général reste porté par la fréquence de chaque période.
    for (const period of PERIODS) {
      const inPeriod = ticks.filter((t) => periodOf(t.minute) === period);
      const expected = inPeriod.reduce((s, t) => s + openingProbability(timing, t), 0);
      if (expected > 0) timing.openings[period].perMinute *= timing.openings[period].cases / expected;
    }
  }
  return timing;
}

function estimateGroupSize(matches: readonly StudiedMatch[], prior: number): CoachHabits["groupSize"] {
  const windows = matches.flatMap((m) => windowsOf(m.changes)).filter((w) => w[0].minute >= HALF_TIME);
  const count = (list: typeof windows, size: number) => list.filter((w) => Math.min(3, w.length) === size).length;
  return record(SCORE_STATES, (state) => {
    const own = windows.filter((w) => scoreState(w[0].lead) === state);
    const weight = (size: number) => (count(own, size) + (prior * count(windows, size)) / windows.length) / (own.length + prior);
    return { weights: [weight(1), weight(2), weight(3)], cases: own.length };
  });
}

export function estimateHabits(
  { club, coach }: Pick<CoachHabits, "club" | "coach">,
  matches: readonly StudiedMatch[],
  /** Les mêmes matchs, vus par les adversaires : ils ne servent qu'à la fréquence des blessures. */
  opponents: readonly StudiedMatch[] = [],
  priors = PRIORS,
): CoachHabits {
  const dates = matches.map((m) => m.date.slice(0, 10)).sort();
  const habits: CoachHabits = {
    club,
    coach,
    from: dates[0],
    through: dates.at(-1)!,
    matches: matches.length,
    timing: estimateTiming(matches, opponents, priors.timing),
    groupSize: estimateGroupSize(matches, priors.timing),
    leavesByRole: record(ROLES, one),
    entersByRole: record(ROLES, one),
    moves: { overall: record(MOVES, one), byScore: record(SCORE_STATES, () => record(MOVES, one)) },
    players: playerRoles(matches),
    pairs: [],
  };

  const choices = matches.flatMap(choicesOf);
  const chosen = choices.filter((c) => !c.forced);
  const counted = new Map<string, number>();
  for (const { out, incoming } of choices) counted.set(`${out.id}>${incoming.id}`, (counted.get(`${out.id}>${incoming.id}`) ?? 0) + 1);
  habits.pairs = [...counted].filter(([, n]) => n >= MIN_CASES).map(([key, cases]) => ({ out: key.split(">")[0], in: key.split(">")[1], index: 1, cases }));

  const tallyLeaves = (target: (p: StudiedPlayer, lead: number) => Index | undefined, prior = priors.leaves) => {
    const tally = new Tally();
    for (const { onPitch, lead, out } of chosen) {
      const total = onPitch.reduce((s, p) => s + leaveWeight(habits, p, lead), 0);
      for (const p of onPitch) tally.add(target(p, lead), Number(p === out), leaveWeight(habits, p, lead) / total);
    }
    tally.apply(prior);
  };
  const tallyEnters = (target: (out: StudiedPlayer, p: StudiedPlayer, lead: number) => Index | undefined) => {
    const tally = new Tally();
    for (const { bench, lead, out, incoming } of choices) {
      const total = bench.reduce((s, p) => s + enterWeight(habits, out, p, lead), 0);
      for (const p of bench) tally.add(target(out, p, lead), Number(p === incoming), enterWeight(habits, out, p, lead) / total);
    }
    tally.apply(priors.enters);
  };
  for (let pass = 0; pass < PASSES; pass++) {
    tallyLeaves((p) => habits.leavesByRole[roleOf(habits, p)]);
    tallyLeaves((p) => habits.players[p.id]?.leaves);
    tallyLeaves((p, lead) => habits.players[p.id]?.leavesByStake[stakeOf(lead)], priors.leavesByStake);
    tallyEnters((_, p) => habits.entersByRole[roleOf(habits, p)]);
    tallyEnters((out, p) => habits.moves.overall[moveOf(roleOf(habits, out), roleOf(habits, p))]);
    tallyEnters((out, p, lead) => habits.moves.byScore[scoreState(lead)][moveOf(roleOf(habits, out), roleOf(habits, p))]);
    tallyEnters((_, p) => habits.players[p.id]?.enters);
    tallyEnters((out, p) => habits.pairs.find((pair) => pair.out === out.id && pair.in === p.id));
  }
  return habits;
}

// ---------------------------------------------------------------- validation croisée

/** Vraisemblance (log) de matchs que ces habitudes n'ont pas vus : fenêtres, sortants, entrants. */
export function score(habits: CoachHabits, match: StudiedMatch) {
  let timing = 0;
  for (const t of ticksOf(match, habits.timing)) {
    const p = Math.min(0.999, Math.max(1e-4, openingProbability(habits.timing, t)));
    timing += Math.log(t.opened ? p : 1 - p);
  }
  let leaves = 0;
  let enters = 0;
  for (const { onPitch, bench, lead, out, incoming, forced } of choicesOf(match)) {
    if (!forced) leaves += Math.log(leaveWeight(habits, out, lead) / onPitch.reduce((s, p) => s + leaveWeight(habits, p, lead), 0));
    enters += Math.log(enterWeight(habits, out, incoming, lead) / bench.reduce((s, p) => s + enterWeight(habits, out, p, lead), 0));
  }
  return { timing, leaves, enters };
}

/** Chaque match est jugé par les habitudes tirées de tous les autres. */
export function crossValidate(matches: readonly StudiedMatch[], priors: Priors) {
  const total = { timing: 0, leaves: 0, enters: 0 };
  for (const match of matches) {
    const s = score(estimateHabits({ club: "", coach: "" }, matches.filter((m) => m !== match), [], priors), match);
    total.timing += s.timing;
    total.leaves += s.leaves;
    total.enters += s.enters;
  }
  return total;
}
