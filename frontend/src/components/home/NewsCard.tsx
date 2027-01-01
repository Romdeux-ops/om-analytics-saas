import Link from "next/link";
import { PosterArt, PressArt } from "@/src/components/home/NewsArt";
import { cn } from "@/src/lib/ui/cn";
import type { NewsItem, NewsCategory } from "@/src/lib/types/news";

const categoryLabels: Record<NewsCategory, string> = {
  mercato: "Mercato",
  match: "Match",
  club: "Club",
  blessure: "Infirmerie",
};

/**
 * `featured` : la grande actu, illustration dessous. `solo` : la même, seule sur toute la largeur.
 * `wide` : illustration à côté du texte. `small` : illustration au-dessus.
 */
export type NewsCardLayout = "featured" | "solo" | "wide" | "small";

function timeAgo(isoDate: string) {
  const diff = Date.now() - new Date(isoDate).getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return "À l'instant";
  if (hours < 24) return `Il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  return `Il y a ${days}j`;
}

function NewsLink({ item, className, children }: { item: NewsItem; className: string; children: React.ReactNode }) {
  if (item.kind === "own") {
    return (
      <Link href={item.url} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

/** @param artVariant vignette de l'article de presse, choisie par `pickArtVariants`. */
export function NewsCard({ item, artVariant = 0, layout }: { item: NewsItem; artVariant?: number; layout: NewsCardLayout }) {
  const featured = layout === "featured" || layout === "solo";
  const size = featured ? "tall" : "small";
  const art =
    item.kind === "own" ? (
      <PosterArt poster={item.poster} size={size} />
    ) : (
      <PressArt category={item.category} variant={artVariant} size={size} />
    );

  return (
    <NewsLink item={item} className="group flex h-full flex-col">
      <article className={cn("flex flex-1 flex-col gap-4", layout === "wide" && "sm:grid sm:grid-cols-2 sm:gap-6", layout === "solo" && "lg:grid lg:grid-cols-2 lg:gap-8")}>
        {!featured && art}

        <div className={cn("flex flex-col", layout !== "featured" && "flex-1")}>
          <p className="label flex items-center gap-2 text-ink/60">
            <span className={cn("px-1.5 py-0.5", item.category === "match" ? "bg-accent text-on-accent" : "bg-ink text-paper")}>
              {categoryLabels[item.category]}
            </span>
            <span>{timeAgo(item.publishedAt)}</span>
          </p>

          <h3
            className={cn(
              "editorial mt-3 text-ink decoration-accent decoration-2 underline-offset-4 group-hover:underline",
              featured ? "text-3xl leading-[1.05] md:text-4xl" : "text-xl leading-tight line-clamp-4",
            )}
          >
            {item.title}
          </h3>

          {item.kind === "own" && (
            <p className={cn("mt-3 leading-relaxed text-ink/70", featured ? "text-[13px]" : "text-xs line-clamp-4")}>{item.excerpt}</p>
          )}

          {layout !== "featured" && <NewsSource item={item} />}
        </div>

        {featured && art}
        {layout === "featured" && <NewsSource item={item} />}
      </article>
    </NewsLink>
  );
}

function NewsSource({ item }: { item: NewsItem }) {
  return (
    <p className="label mt-auto flex items-center gap-1.5 pt-4 text-ink/50">
      {item.source}
      <span className="arrow text-ink">{item.kind === "own" ? "→" : "↗"}</span>
    </p>
  );
}
