/**
 * Contrôles de la synchro de la presse : une seule adresse lue, ni extrait ni photo enregistrés, anciens liens Google
 * News ignorés mais conservés. Flux simulé et base embarquée. Usage : `bun run press:check`.
 */
import { getNewsItemsByKind, pickDistinctPress, pruneStalePressArticles, upsertNewsItems, type NewsItemRecord } from "@om/db";
import { createSupabaseTestDb } from "@om/db/testing";
import { fetchPressArticles } from "../src/news";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const DAY = 24 * 3_600_000;
const NOW = Date.UTC(2026, 11, 22, 12);
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
const article = (id: string, title: string, daysAgo: number, url = `https://www.laprovence.com/${id}`): NewsItemRecord => ({
  id, kind: "article", title, excerpt: null, url, source: "La Provence", category: "club", publishedAt: iso(daysAgo),
});
const google = (id: string, title: string, daysAgo: number) => article(id, title, daysAgo, `https://news.google.com/rss/articles/${id}`);

const item = (title: string, daysAgo: number, extra = "") => `<item><title>${title}</title><link>https://www.laprovence.com/${encodeURIComponent(title)}</link>
  <description>Un joueur blessé au genou</description><pubDate>${new Date(NOW - daysAgo * DAY).toUTCString()}</pubDate>
  <enclosure url="https://images.laprovence.com/photo.jpg" type="image/jpeg"/>${extra}</item>`;
const FEED = `<rss><channel>${[
  item("OM : Genesio fait le point avant Brest", 1),
  item("OM : la billetterie ouvre lundi", 2),
  item("OM : entretien réservé aux abonnés", 1, "<category>Premium</category>"),
  item("OM : un vieux sujet du mois dernier", 30),
].join("")}</channel></rss>`;

const requested: string[] = [];
let feedDown = false;
globalThis.fetch = (async (input: string | URL | Request) => {
  requested.push(String(input instanceof Request ? input.url : input));
  return feedDown ? new Response("", { status: 503 }) : new Response(FEED);
}) as typeof fetch;

const since = new Date(NOW - 14 * DAY);
const found = await fetchPressArticles([], since);
check("une seule adresse lue, celle de La Provence", requested.join() === "https://www.laprovence.com/rss/om.xml", requested.join());
check("articles récents seulement, sans ceux réservés aux abonnés", found.length === 2, found.map((a) => a.title).join(" | "));
check("ni extrait ni photo repris", found.every((a) => a.excerpt === null) && !JSON.stringify(found).includes("photo"));
check("l'extrait sert toujours à classer l'article", found[0]?.category === "blessure");
check("un ancien titre Google News n'écarte pas l'article du journal", (await fetchPressArticles([google("g", "OM : Genesio fait le point avant Brest", 1)], since)).length === 2);
check("un article déjà en base n'est pas repris", (await fetchPressArticles(found, since)).length === 0);
feedDown = true;
check("flux en panne : erreur signalée", await fetchPressArticles([], since).then(() => false, () => true));

// ------------------------------------------------------------------ base
const { db } = await createSupabaseTestDb();
const TITLES = ["Genesio prépare Brest", "La billetterie ouvre", "Le stage hivernal débute", "Gouiri élu joueur du mois", "Un nouveau sponsor arrive", "Hojbjerg veut rester", "Koum signe pro"];
await upsertNewsItems(db, [
  ...TITLES.map((title, i) => article(`p${i}`, `OM : ${title}`, 20 + i)),
  google("g1", "OM : actu récente chez un autre journal", 0),
  google("g2", "OM : actu ancienne chez un autre journal", 40),
]);
const distinct = pickDistinctPress(await getNewsItemsByKind(db, "article"));
check("lecture : aucun lien Google News, le reste au complet", distinct.length === TITLES.length && distinct.every((a) => !a.url.includes("google")), `${distinct.length} articles`);
const removed = await pruneStalePressArticles(db, new Date(NOW - 14 * DAY), 5);
const left = (await getNewsItemsByKind(db, "article")).map((a) => a.id).sort().join();
check("purge : cinq articles affichables restent, les liens Google News ne sont pas supprimés", removed === 2 && left === "g1,g2,p0,p1,p2,p3,p4", left);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
