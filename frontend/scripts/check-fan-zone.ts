/**
 * Contrôles de la Fan Zone : textes saisis, réactions, sondages ouverts et relecture du direct, sur des données figées ;
 * signal des salons, sur les vraies migrations (PGlite).
 * Usage : `bun run scripts/check-fan-zone.ts` depuis `frontend/`.
 */
import { createSupabaseTestDb } from "@om/db/testing";
import { arrivedSince, mergeById, rereadThreads } from "@/src/lib/fan-zone/merge";
import { aggregateReactions } from "@/src/lib/fan-zone/message-enrichment";
import { isPollOpen } from "@/src/lib/fan-zone/polls";
import { sanitizeText } from "@/src/lib/fan-zone/sanitize";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// --- Textes ------------------------------------------------------------------
// Bug d'origine : tout ce qui se trouvait entre « < » et « > » disparaissait du message.
for (const text of ["OM <3 et 1 < 2 > 0", "Allez l'OM <3 <3 >>>", "2-1 ? > 3-0"]) {
  const kept = sanitizeText(text, 500);
  check(`gardé tel quel : ${text}`, kept === text, kept === text ? "" : kept);
}
check("balises retirées, texte gardé", sanitizeText("<b>Allez</b> <img src=x onerror=alert(1)>l'OM<br/>", 500) === "Allez l'OM");
check("un message fait seulement de balises est vide", sanitizeText("<script></script>", 500) === "");
check("espaces retirés, longueur bornée", sanitizeText("  abcdef  ", 3) === "abc");

// --- Réactions ---------------------------------------------------------------
const rows = [
  { id: 11, message_id: 1, emoji: "🔥", user_id: "a" },
  { id: 12, message_id: 1, emoji: "👏", user_id: "b" },
  { id: 13, message_id: 1, emoji: "👏", user_id: "c" },
  { id: 14, message_id: 9, emoji: "👏", user_id: "a" },
];
const meta = aggregateReactions(rows, [1, 2], "a");
const first = meta.get(1);
check("décompte par emoji, le plus choisi d'abord", first?.reactions.map((r) => r.emoji + r.count).join(" ") === "👏2 🔥1");
check("ma réaction est reconnue", first?.user_reaction === "🔥");
// Une réaction retirée n'arrive en direct qu'avec son identifiant : sans cette liste, elle resterait affichée.
check("identifiants gardés, ceux des autres messages écartés", first?.reaction_ids.join() === "11,12,13");
check("message sans réaction : rien, pas une erreur", meta.get(2)?.reactions.length === 0 && meta.get(2)?.reaction_ids.length === 0);

// --- Sondages ----------------------------------------------------------------
// Bug d'origine : un sondage fermé restait sous « Sondages actifs ».
const now = Date.UTC(2027, 0, 2, 12);
const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
check("sondage sans date de clôture : ouvert", isPollOpen({ is_active: true, closes_at: null }, now));
check("sondage avant sa clôture : ouvert, à l'heure dite : fermé", isPollOpen({ is_active: true, closes_at: at(1) }, now) && !isPollOpen({ is_active: true, closes_at: at(0) }, now));
check("sondage fermé par un administrateur : fermé, même avant sa date", !isPollOpen({ is_active: false, closes_at: at(1) }, now));

// --- Relecture après une coupure -----------------------------------------------
const entry = (id: number, extra: { pending?: boolean } = {}) => ({ id, created_at: at(id), ...extra });
const ids = (list: { id: number }[]) => list.map((e) => e.id).join();
const shown = [entry(1), entry(2), entry(3)];
check("direct et relecture livrent le même message : un seul reste", ids(mergeById(shown, [entry(3), entry(4)])) === "1,2,3,4");
check("supprimé pendant la coupure : il disparaît", ids(arrivedSince(shown, [entry(1), entry(2)], new Set([1, 2, 3]))) === "");
check("arrivé pendant la lecture : il est gardé", ids(arrivedSince([...shown, entry(4)], shown, new Set([1, 2, 3]))) === "4");
check("en cours d'envoi : il est gardé", ids(arrivedSince([entry(-9, { pending: true }), ...shown], shown, new Set([-9, 1, 2, 3]))) === "-9");
const applyThreads = await rereadThreads({ 1: [entry(11), entry(12)] }, async () => [entry(12), entry(13)]);
const reread = applyThreads({ 1: [entry(11), entry(12), entry(14)], 2: [entry(21)] });
check("fil déplié : relu, sans perdre la réponse arrivée entre-temps", ids(reread[1]) === "12,13,14" && ids(reread[2]) === "21");

// --- Signal des salons ---------------------------------------------------------
const pg = await createSupabaseTestDb();
await pg.exec(`
  INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-000000000001', 'admin@test'), ('00000000-0000-0000-0000-000000000002', 'fan@test');
  UPDATE profiles SET role = 'admin' WHERE display_name = 'admin';
  INSERT INTO rooms (id, name, slug) VALUES (901, 'Virage', 'virage'), (902, 'Tribune', 'tribune');
`);
/** Exécute une requête avec un compte, comme l'API ; renvoie les salons signalés, ou le refus. */
async function signalled(user: 1 | 2, sql: string): Promise<string> {
  await pg.exec("UPDATE rooms SET changed_at = 'epoch'");
  await pg.exec(`SET test.uid = '00000000-0000-0000-0000-00000000000${user}'; SET ROLE authenticated`);
  try {
    await pg.exec(sql);
  } catch (error) {
    return (error as Error).message;
  } finally {
    await pg.exec("RESET ROLE; RESET test.uid");
  }
  return ids(await pg.query<{ id: number }>("SELECT id FROM rooms WHERE changed_at > 'epoch' ORDER BY id"));
}
const signals = async (label: string, sql: string, expected = "901") => {
  const got = await signalled(1, sql);
  check(`signal : ${label}`, got === expected, got || "aucun");
};
await signals("sondage créé, avec ses choix", "INSERT INTO polls (id, room_id, question) VALUES (801, 901, 'Qui marque ?'); INSERT INTO poll_options (id, poll_id, label) VALUES (701, 801, 'Gouiri'), (702, 801, 'Paixão')");
check("un vote ne signale pas le salon", (await signalled(2, "INSERT INTO votes (poll_id, option_id, user_id) VALUES (801, 701, auth.uid())")) === "");
await signals("sondage fermé", "UPDATE polls SET is_active = false WHERE id = 801");
await signals("débat ouvert", "INSERT INTO debates (id, room_id, question) VALUES (601, 901, 'Quel onze ?')");
await signals("débat clos", "UPDATE debates SET is_active = false WHERE id = 601");
await signals("sondage supprimé", "DELETE FROM polls WHERE id = 801");
await pg.exec("INSERT INTO polls (id, room_id, question) VALUES (802, 901, 'Dernier ?'); INSERT INTO poll_options (id, poll_id, label) VALUES (703, 802, 'Oui')");
await signalled(2, "INSERT INTO votes (poll_id, option_id, user_id) VALUES (802, 703, auth.uid())");
await signals("salon supprimé avec son débat et son sondage : aucun autre salon touché", "DELETE FROM rooms WHERE id = 901", "");
// Bug d'origine : les sondages d'un salon supprimé restaient en base, sans salon.
const left = await pg.query("SELECT id FROM polls WHERE id = 802 UNION ALL SELECT id FROM poll_options WHERE poll_id = 802 UNION ALL SELECT id FROM votes WHERE poll_id = 802");
check("salon supprimé : ses sondages, leurs choix et leurs votes partent avec lui", left.length === 0, `${left.length} ligne(s) restante(s)`);
check("un supporter ne peut pas signaler un salon", (await signalled(2, "UPDATE rooms SET changed_at = now()")) === "");
// Une ligne close devient illisible pour un visiteur : diffuser `polls` ou `debates` ne l'avertirait pas.
const live = (await pg.query<{ name: string }>("SELECT tablename AS name FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY 1")).map((t) => t.name).join();
check("tables diffusées en direct", live === "debate_posts,message_likes,message_reactions,messages,poll_options,rooms,votes", live);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
