/**
 * Indice de session posé sur <html> avant le premier affichage : une page commune à tous peut masquer un bloc aux
 * supporters connectés (`in-data-signed-in:hidden`) sans clignotement ni saut. Il ne sert qu'à l'affichage : les droits
 * sont vérifiés côté serveur. `AuthProvider` le corrige ensuite d'après la session réelle.
 */
const SIGNED_IN_ATTRIBUTE = "data-signed-in";

/** Cookie de session Supabase, parfois découpé (« .0 », « .1 »). Le « code-verifier » d'une inscription en cours n'en est pas un. */
export const SESSION_COOKIE = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=[^;]/;

export const SESSION_HINT_SCRIPT = `try{document.documentElement.toggleAttribute("${SIGNED_IN_ATTRIBUTE}",${SESSION_COOKIE}.test(document.cookie))}catch{}`;

export function syncSessionHint(signedIn: boolean) {
  document.documentElement.toggleAttribute(SIGNED_IN_ATTRIBUTE, signedIn);
}
