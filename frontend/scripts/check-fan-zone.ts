/**
 * Contrôles de la Fan Zone : nettoyage des textes saisis et décompte des réactions, sur des données figées.
 * Usage : `bun run scripts/check-fan-zone.ts` depuis `frontend/`.
 */
import { aggregateReactions } from "@/src/lib/fan-zone/message-enrichment";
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

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
