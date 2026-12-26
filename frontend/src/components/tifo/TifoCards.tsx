/** Bleu et blanc des cartons : les mêmes de jour et en nocturne. */
export const TIFO_BLUE = "#00a3e0";
export const TIFO_WHITE = "#f4f1ea";

/** Durée du retournement d'un carton. */
export const TIFO_FLIP_MS = 320;

export interface TifoCard {
  color: string;
  /** Départ du retournement, en ms. */
  delay: number;
}

/** Petit décalage déterministe : la tribune ne lève pas ses cartons au même instant. */
export function tifoJitter(col: number, row: number): number {
  return ((col * 7 + row * 13) % 5) * 9;
}

/** Les cartons d'un tifo, à placer dans une grille CSS dont les colonnes et les lignes sont fixées. */
export function TifoCards({ cards, still = false }: { cards: readonly TifoCard[]; still?: boolean }) {
  return cards.map((card, i) => (
    <div
      key={i}
      className="tifo-card"
      style={{
        backgroundColor: card.color,
        animation: still ? "none" : undefined,
        animationDelay: still ? undefined : `${Math.round(card.delay)}ms`,
        animationDuration: still ? undefined : `${TIFO_FLIP_MS}ms`,
      }}
    />
  ));
}
