import { unstable_cache } from "next/cache";
import type { MatchKey } from "@/src/lib/preview/insights";
import type { ComposedPreview, KeyPlayer, Tendency } from "@/src/lib/preview/compose";
import { decodeHtmlEntities } from "@/src/lib/text/html-entities";

export interface ScrapedPressArticle {
  title: string;
  source: string;
  url: string;
  publishedAt?: string;
}

/** Champs que le staff peut réécrire. Tout le reste est recalculé à chaque affichage. */
export interface EditorialOverrides {
  headline?: string;
  subheadline?: string;
  paragraphs?: string[];
  tacticalKeys?: MatchKey[];
  keyPlayer?: KeyPlayer | null;
  opponentKeyPlayer?: KeyPlayer | null;
  tendency?: Tendency | null;
  homeCoach?: string;
  awayCoach?: string;
}

export const OVERRIDABLE_FIELDS = [
  "headline",
  "subheadline",
  "paragraphs",
  "tacticalKeys",
  "keyPlayer",
  "opponentKeyPlayer",
  "tendency",
  "homeCoach",
  "awayCoach",
] as const satisfies readonly (keyof EditorialOverrides)[];

export interface MatchEditorialPreview extends ComposedPreview {
  readTimeMinutes: number;
  /** Date du dernier match pris en compte dans les chiffres. */
  dataThrough: string | null;
  pressArticles: ScrapedPressArticle[];
  /** Ce que le staff a réécrit pour ce match. */
  overrides: EditorialOverrides;
}

/** Ne garde que les champs réécrits connus (d'anciens enregistrements contiennent tout l'article). */
export function readOverrides(stored: Record<string, unknown> | null | undefined): EditorialOverrides {
  if (!stored) return {};
  return Object.fromEntries(
    OVERRIDABLE_FIELDS.filter((key) => stored[key] !== undefined).map((key) => [key, stored[key]]),
  ) as EditorialOverrides;
}

export function readTimeOf(paragraphs: readonly string[]): number {
  const words = paragraphs.join(" ").split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

/** Texte d'une balise RSS : sans marqueurs CDATA, entités décodées, espaces normalisées. */
function rssText(raw = ""): string {
  return decodeHtmlEntities(raw.replace(/<!\[CDATA\[|\]\]>/g, "")).replace(/\s+/g, " ").trim();
}

interface RssItem {
  title: string;
  link: string;
  pubDate?: string;
}

export function parseRssItems(xml: string): RssItem[] {
  return [...xml.matchAll(/<item[\s\S]*?>([\s\S]*?)<\/item>/gi)].flatMap(([, block]) => {
    const tag = (name: string) => rssText(block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1]);
    const title = tag("title");
    const link = tag("link");
    return title && link ? [{ title, link, pubDate: tag("pubDate") || undefined }] : [];
  });
}

/** Flux publics des journaux. Seuls le titre, la date et le lien sont repris : ni extrait, ni photo. */
const PRESS_FEEDS = [
  { source: "Foot Mercato", url: "https://www.footmercato.net/flux-rss" },
  { source: "La Provence", url: "https://www.laprovence.com/rss/om.xml" },
];

const PRESS_MAX_AGE_MS = 21 * 24 * 3600 * 1000;
const PRESS_LIMIT = 6;
/** Liens de streaming, paris et codes promo : jamais dans la revue de presse. */
const PRESS_EXCLUDED = /streaming|gratuit|code promo|\bcotes?\b|bookmaker|paris sportifs/i;

/**
 * Revue de presse de l'affiche : articles récents qui citent l'adversaire d'abord,
 * puis l'actualité de l'OM si la première liste est courte.
 */
export async function getMatchPress(opponent: string): Promise<ScrapedPressArticle[]> {
  return unstable_cache(
    async () => {
      const lists = await Promise.all(
        PRESS_FEEDS.map(async ({ source, url }) => {
          try {
            const res = await fetch(url, {
              headers: { "User-Agent": "Mozilla/5.0", Accept: "application/rss+xml" },
              cache: "no-store",
              signal: AbortSignal.timeout(8000),
            });
            return res.ok ? parseRssItems(await res.text()).map((item) => ({ ...item, source })) : [];
          } catch (err) {
            console.warn(`[match-preview] Erreur sur le flux ${url}:`, err);
            return [];
          }
        }),
      );

      const seen = new Set<string>();
      const recent = lists
        .flat()
        .filter((item) => {
          if (PRESS_EXCLUDED.test(item.title)) return false;
          const key = item.title.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          const published = item.pubDate ? Date.parse(item.pubDate) : NaN;
          return Number.isNaN(published) || Date.now() - published < PRESS_MAX_AGE_MS;
        })
        .sort((a, b) => (Date.parse(b.pubDate ?? "") || 0) - (Date.parse(a.pubDate ?? "") || 0));
      const aboutOm = /\bOM\b|marseille/i;
      const aboutOpponent = (title: string) => title.toLowerCase().includes(opponent.toLowerCase());
      const fixture = recent.filter((i) => aboutOpponent(i.title) && aboutOm.test(i.title));
      const others = recent.filter((i) => !fixture.includes(i) && aboutOm.test(i.title));

      return [...fixture, ...others].slice(0, PRESS_LIMIT).map(({ title, source, link, pubDate }) => ({
        title,
        source,
        url: link,
        publishedAt: pubDate,
      }));
    },
    [`match-press-v3-${opponent}`],
    { revalidate: 1800, tags: ["match-preview"] },
  )();
}
