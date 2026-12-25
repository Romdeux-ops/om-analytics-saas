import { unstable_cache } from "next/cache";
import { getArticleImage } from "@/src/lib/data/article-image";
import type { MatchKey } from "@/src/lib/preview/insights";
import type { ComposedPreview, KeyPlayer, Tendency } from "@/src/lib/preview/compose";
import { decodeHtmlEntities } from "@/src/lib/text/html-entities";

export interface ScrapedPressArticle {
  title: string;
  source: string;
  url: string;
  publishedAt?: string;
  imageUrl?: string;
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

export function parseRssItems(xml: string): Array<{
  title: string;
  link: string;
  source: string;
  description: string;
  pubDate?: string;
}> {
  const itemRegex = /<item[\s\S]*?>([\s\S]*?)<\/item>/gi;
  const items: Array<{
    title: string;
    link: string;
    source: string;
    description: string;
    pubDate?: string;
  }> = [];

  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const titleMatch = block.match(/<title[\s\S]*?>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link[\s\S]*?>([\s\S]*?)<\/link>/i);
    const sourceMatch = block.match(/<source[\s\S]*?>([\s\S]*?)<\/source>/i);
    const descMatch = block.match(/<description[\s\S]*?>([\s\S]*?)<\/description>/i);
    const pubDateMatch = block.match(/<pubDate[\s\S]*?>([\s\S]*?)<\/pubDate>/i);

    const rawTitle = rssText(titleMatch?.[1]);
    const link = rssText(linkMatch?.[1]);
    let source = rssText(sourceMatch?.[1]) || "Presse sportive";
    const description = rssText(descMatch?.[1]).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const pubDate = rssText(pubDateMatch?.[1]);

    if (!rawTitle || !link) continue;

    // Extraire la source si incluse dans le titre (ex: "... - RMC Sport")
    let title = rawTitle;
    if (source === "Presse sportive" && title.includes(" - ")) {
      const parts = title.split(" - ");
      const possibleSource = parts[parts.length - 1].trim();
      if (possibleSource.length < 30) {
        source = possibleSource;
        title = parts.slice(0, -1).join(" - ").trim();
      }
    } else if (title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    }

    items.push({ title, link, source, description, pubDate });
  }
  return items;
}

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
      const query = encodeURIComponent(`("Marseille" OR "OM") "${opponent}" football`);
      const feeds = [
        `https://news.google.com/rss/search?q=${query}&hl=fr&gl=FR&ceid=FR:fr`,
        "https://www.footmercato.net/flux-rss",
        "https://www.laprovence.com/rss/om.xml",
      ];
      const lists = await Promise.all(
        feeds.map(async (url) => {
          try {
            const res = await fetch(url, {
              headers: { "User-Agent": "Mozilla/5.0", Accept: "application/rss+xml" },
              cache: "no-store",
              signal: AbortSignal.timeout(8000),
            });
            return res.ok ? parseRssItems(await res.text()) : [];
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

      return Promise.all(
        [...fixture, ...others].slice(0, PRESS_LIMIT).map(async (item) => ({
          title: item.title,
          source: item.source,
          url: item.link,
          publishedAt: item.pubDate,
          imageUrl: (await getArticleImage(item.link)) ?? undefined,
        })),
      );
    },
    [`match-press-v2-${opponent}`],
    { revalidate: 1800, tags: ["match-preview"] },
  )();
}
