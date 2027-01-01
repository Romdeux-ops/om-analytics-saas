import type { Metadata } from "next";
import { NewsSection } from "@/src/components/home/NewsFeed";
import { getOwnNews } from "@/src/lib/data/news";
import { ART_VARIANTS, composeFrontPage } from "@/src/lib/home/front-page";
import { PressArt } from "@/src/components/home/NewsArt";
import type { NewsCategory, PressNews } from "@/src/lib/types/news";

export const metadata: Metadata = { title: "Aperçu : actus de la Une", robots: { index: false } };

const CATEGORIES: NewsCategory[] = ["mercato", "match", "blessure", "club"];

/** Faux articles, pour juger la mise en page seulement. */
const example = (i: number, category: NewsCategory): PressNews => ({
  kind: "press",
  id: `exemple-${i}`,
  title: ["Titre d'exemple assez court", "Titre d'exemple nettement plus long, pour vérifier que la carte tient sur trois ou quatre lignes sans déborder"][i % 2],
  category,
  publishedAt: new Date(Date.now() - i * 5 * 3_600_000).toISOString(),
  url: "https://exemple.test/",
  source: "Journal d'exemple",
});

/**
 * Outil de développement : la rubrique avec de une à cinq actus, puis toutes les vignettes. `?actus=site` ne garde que
 * nos propres actus, tirées de la base. `.dev.tsx` : absent du site construit (next.config.ts).
 */
export default async function FrontPagePreview({ searchParams }: { searchParams: Promise<{ actus?: string }> }) {
  const own = (await searchParams).actus === "site" ? composeFrontPage([], await getOwnNews()) : null;
  return (
    <main className="mx-auto max-w-[1400px] space-y-16 px-4 py-8 md:px-8 lg:px-12">
      {[5, 4, 3, 2, 1].map((count) => (
        <NewsSection key={count} news={own ? own.slice(0, count) : Array.from({ length: count }, (_, i) => example(i, count === 5 ? "match" : CATEGORIES[(i + count) % 4]))} />
      ))}
      {CATEGORIES.map((category) => (
        <div key={category} className="grid grid-cols-2 gap-4 md:grid-cols-3" id={category}>
          {Array.from({ length: ART_VARIANTS }, (_, variant) => (
            <PressArt key={variant} category={category} variant={variant} size="small" />
          ))}
        </div>
      ))}
    </main>
  );
}
