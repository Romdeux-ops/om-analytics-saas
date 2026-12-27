/**
 * Habitudes de remplacement d'un entraîneur : des tendances agrégées, jamais la liste des changements.
 * Les fichiers de ce format sont générés par `scripts/study-substitutions.ts`, puis lus par `policy.ts`.
 *
 * Un indice vaut 1 quand rien ne distingue le cas de la moyenne, 2 quand il arrive deux fois plus souvent.
 * `cases` donne le nombre de cas observés : plus il est petit, plus l'indice a été ramené vers 1.
 */
export const ROLES = ["CB", "FB", "CM", "AM", "ST"] as const;
/** Défenseur central, latéral, milieu axial, milieu offensif ou ailier, avant-centre. */
export type Role = (typeof ROLES)[number];

export const SCORE_STATES = ["trailing", "level", "leading", "leadingWide"] as const;
/** Mené, nul, un but d'avance, deux buts ou plus. */
export type ScoreState = (typeof SCORE_STATES)[number];

export const STAKES = ["trailing", "level", "ahead"] as const;
/** Mené, nul, devant. Moins fin que `ScoreState`, car il s'agit des sorties d'un seul joueur : quelques cas par saison. */
export type Stake = (typeof STAKES)[number];

export const MOVES = ["sameRole", "sameLine", "forward", "back", "centreBack", "openDefence", "strikerBack"] as const;
/**
 * Même rôle, même ligne mais autre rôle, une ligne ou plus vers l'avant, vers l'arrière. Trois cas rares sont à part,
 * pour ne pas passer pour aussi courants que les autres : `centreBack`, un central entre pour un autre rôle ou
 * laisse sa place à un latéral ; `openDefence`, un défenseur laisse sa place à un joueur plus offensif ;
 * `strikerBack`, un avant-centre laisse la sienne à un milieu axial ou à un défenseur.
 */
export type Move = (typeof MOVES)[number];

export const PERIODS = ["halfTime", "47-59", "60-69", "70-79", "80-86", "87-92"] as const;
export type Period = (typeof PERIODS)[number];
export const PHASES = ["before70", "from70"] as const;
export type Phase = (typeof PHASES)[number];

export const WINDOWS_USED = ["0", "1", "2"] as const;
export type WindowsUsed = (typeof WINDOWS_USED)[number];

export interface Index {
  index: number;
  cases: number;
}

export interface ByScore<K extends string> {
  overall: Record<K, Index>;
  byScore: Record<ScoreState, Record<K, Index>>;
}

export interface PlayerHabit {
  name: string;
  role: Role;
  /** Tendance à sortir quand il est titulaire, à rôle et score égaux. */
  leaves: Index;
  /** Ce que le score y change : un joueur cadre reste quand il faut un but, et sort plutôt quand l'équipe est devant. */
  leavesByStake: Record<Stake, Index>;
  /** Tendance à entrer quand il est sur le banc, à rôle égal. */
  enters: Index;
}

export interface CoachHabits {
  club: string;
  coach: string;
  /** Premier et dernier match étudiés (AAAA-MM-JJ), et leur nombre. */
  from: string;
  through: string;
  matches: number;
  timing: {
    /** Sortie sur blessure avant la pause, mesurée sur les deux équipes des matchs étudiés. */
    firstHalfInjury: { probability: number; cases: number; teamMatches: number };
    /** Plus petit écart observé entre deux arrêts de jeu utilisés, en minutes : jamais deux fenêtres coup sur coup. */
    minGap: { minutes: number; cases: number };
    /** Probabilité, par minute, d'ouvrir une fenêtre de changement (à la mi-temps : en une fois). */
    openings: Record<Period, { perMinute: number; cases: number }>;
    byScore: Record<ScoreState, Record<Phase, Index>>;
    byVenue: Record<"home" | "away", Index>;
    /** Selon le nombre de fenêtres déjà utilisées : un entraîneur solde ses changements quand la fin approche. */
    byWindowsUsed: Record<WindowsUsed, Record<Period, Index>>;
  };
  /** Nombre de fenêtres de un, deux et trois joueurs, ramené vers la répartition générale. */
  groupSize: Record<ScoreState, { weights: [number, number, number]; cases: number }>;
  /** Sans le score : son effet se lit joueur par joueur (`leavesByStake`), pas poste par poste. */
  leavesByRole: Record<Role, Index>;
  entersByRole: Record<Role, Index>;
  /** Tendance générale, puis ce que chaque score y change : une situation rare retombe sur la tendance générale. */
  moves: ByScore<Move>;
  players: Record<string, PlayerHabit>;
  /** Duos vus au moins trois fois, au-delà de ce que les tendances de chacun expliquent. */
  pairs: { out: string; in: string; index: number; cases: number }[];
}
