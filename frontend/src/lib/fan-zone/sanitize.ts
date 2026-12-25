/** Une balise HTML, pas un simple signe : « <3 » et « 1 < 2 > 0 » doivent rester lisibles. */
const HTML_TAG = /<\/?[a-z][^<>]*>/gi;

/** Texte saisi par un supporter ou un administrateur : sans balises, borné à `maxLen`. */
export function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().replace(HTML_TAG, "").slice(0, maxLen);
}
