import { NewsCard, type NewsCardLayout } from "@/src/components/home/NewsCard";
import { getFrontPageNews } from "@/src/lib/data/news";
import { pickArtVariants } from "@/src/lib/home/front-page";
import type { NewsItem } from "@/src/lib/types/news";
import { cn } from "@/src/lib/ui/cn";

export async function NewsFeed({ className }: { className?: string }) {
  return <NewsSection news={await getFrontPageNews()} className={className} />;
}

/**
 * La rubrique d'actualité, de une à cinq actus. La grille s'adapte à leur nombre pour ne laisser aucune case vide ;
 * sans actu, la rubrique disparaît.
 */
export function NewsSection({ news, className }: { news: readonly NewsItem[]; className?: string }) {
  const [featured, ...rest] = news;
  if (!featured) return null;

  const variants = pickArtVariants(news);
  const hasPress = news.some((item) => item.kind === "press");
  const hasOwn = news.some((item) => item.kind === "own");
  // Deux actus : deux moitiés. Trois : deux larges, l'une sur l'autre. Quatre : la dernière occupe toute la ligne.
  const pair = rest.length === 1;
  const isWide = (i: number) => rest.length === 2 || (rest.length === 3 && i === 2);
  const card = (item: NewsItem, layout: NewsCardLayout) => <NewsCard item={item} artVariant={variants.get(item.id)} layout={layout} />;

  return (
    <section className={cn("border-t-[6px] border-ink pt-3", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="label text-ink/60">
          <span className="text-accent-text">04</span> — Actu du club
        </p>
        <p className="label text-ink/60">{[hasPress && "Presse", hasOwn && "OM Analytics"].filter(Boolean).join(" & ")}</p>
      </div>
      <h2 className="display mt-3 border-b border-ink pb-4 text-5xl text-ink md:text-7xl">
        {hasPress ? <>Ce qu&apos;on dit de l&apos;OM</> : <>L&apos;OM en chiffres</>}
      </h2>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div
          className={cn(
            "border-b border-ink py-6",
            rest.length === 0 ? "lg:col-span-12" : "lg:border-b-0 lg:border-r lg:pr-8",
            pair ? "lg:col-span-6" : rest.length > 0 && "lg:col-span-5",
          )}
        >
          {card(featured, rest.length === 0 ? "solo" : "featured")}
        </div>

        {pair && <div className="border-b border-ink/25 py-6 lg:col-span-6 lg:border-b-0 lg:pl-8">{card(rest[0], "featured")}</div>}

        {rest.length > 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:col-span-7 lg:grid-cols-[calc(50%+1rem)_1fr]">
            {rest.map((item, i) => (
              <div
                key={item.id}
                className={cn(
                  "border-b border-ink/25 py-6",
                  isWide(i)
                    ? "sm:col-span-2 lg:pl-8"
                    : i % 2 === 0
                      ? "sm:border-r sm:border-r-ink/25 sm:pr-6 lg:pl-8"
                      : "sm:pl-6",
                )}
              >
                {card(item, isWide(i) ? "wide" : "small")}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
