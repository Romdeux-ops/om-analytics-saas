/** Entités nommées courantes dans la presse française. La casse compte : `&Eacute;` n'est pas `&eacute;`. */
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
  agrave: "à", acirc: "â", ccedil: "ç", egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  icirc: "î", iuml: "ï", ocirc: "ô", ugrave: "ù", ucirc: "û", uuml: "ü", oelig: "œ", aelig: "æ",
  Agrave: "À", Acirc: "Â", Ccedil: "Ç", Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  Icirc: "Î", Iuml: "Ï", Ocirc: "Ô", Ugrave: "Ù", Ucirc: "Û", Uuml: "Ü", OElig: "Œ", AElig: "Æ",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»",
  ndash: "–", mdash: "—", hellip: "…", euro: "€", deg: "°", middot: "·", bull: "•",
};

/** Caractère d'un code numérique, ou null s'il n'est pas affichable (contrôle, demi-codet, hors Unicode). */
function characterOf(code: number): string | null {
  const isControl = (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || (code >= 0x7f && code <= 0x9f);
  const isSurrogate = code >= 0xd800 && code <= 0xdfff;
  return isControl || isSurrogate || code > 0x10ffff ? null : String.fromCodePoint(code);
}

/**
 * Décode les entités HTML numériques (`&#233;`, `&#xE9;`) et nommées courantes, en une seule passe :
 * `&amp;lt;` donne `&lt;`, jamais `<`. Une entité inconnue ou invalide reste telle quelle.
 *
 * Le résultat est du texte, pas du HTML sûr : à afficher par React, jamais comme balisage.
 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z]+));/gi, (entity, hex?: string, decimal?: string, name?: string) => {
    if (name) return Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : entity;
    return characterOf(hex ? parseInt(hex, 16) : Number(decimal)) ?? entity;
  });
}
