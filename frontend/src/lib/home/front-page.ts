/** Ce que la Une met dans sa rubrique d'actualité, et avec quelle vignette. Code pur. */
import type { NewsItem, PressNews } from "@/src/lib/types/news";
import type { OwnNewsSet } from "./own-news";

const DAY = 24 * 3_600_000;

export const FRONT_PAGE_SIZE = 5;
/** Au-delà d'une semaine, un article passe après nos propres actus ; au-delà de trois, il ne paraît plus. */
const FRESH_PRESS = 7 * DAY;
const OLDEST_PRESS = 21 * DAY;

/**
 * L'actu du moment, puis la presse récente. Nos autres actus ne servent qu'à compléter, et la presse plus ancienne
 * qu'en dernier recours. Mieux vaut une rubrique courte que du remplissage.
 * @param press articles distincts, du plus récent au plus ancien.
 */
export function composeFrontPage(press: readonly PressNews[], own: OwnNewsSet, now = Date.now()): NewsItem[] {
  const age = (item: PressNews) => now - new Date(item.publishedAt).getTime();
  return [
    ...(own.lead ? [own.lead] : []),
    ...press.filter((item) => age(item) <= FRESH_PRESS),
    ...own.others,
    ...press.filter((item) => age(item) > FRESH_PRESS && age(item) <= OLDEST_PRESS),
  ].slice(0, FRONT_PAGE_SIZE);
}

/** Trois dessins par catégorie, chacun sur papier et sur encre : assez pour cinq articles de la même catégorie. */
export const ART_VARIANTS = 6;

function hash(text: string): number {
  let h = 0;
  for (const char of text) h = (Math.imul(h, 31) + char.codePointAt(0)!) >>> 0;
  return h;
}

/**
 * Vignette de chaque article de presse, tirée de son identifiant. Si deux articles d'une même catégorie tombent sur
 * la même, le plus récent prend la suivante : un article qui arrive ne change pas les vignettes déjà vues.
 */
export function pickArtVariants(items: readonly NewsItem[]): ReadonlyMap<string, number> {
  const variants = new Map<string, number>();
  const taken = new Set<string>();
  const oldestFirst = items
    .filter((item) => item.kind === "press")
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt) || a.id.localeCompare(b.id));
  for (const { id, category } of oldestFirst) {
    let variant = hash(id) % ART_VARIANTS;
    for (let tries = 1; taken.has(`${category}-${variant}`) && tries < ART_VARIANTS; tries++) variant = (variant + 1) % ART_VARIANTS;
    taken.add(`${category}-${variant}`);
    variants.set(id, variant);
  }
  return variants;
}
