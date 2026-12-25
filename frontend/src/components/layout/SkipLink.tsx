/** Identifiant du `main` de la mise en page commune, cible du lien d'évitement. */
export const MAIN_CONTENT_ID = "contenu";

/** Premier élément atteint au clavier, invisible tant qu'il n'a pas le focus : saute l'en-tête et le menu. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="label sr-only z-50 border border-ink bg-accent text-on-accent focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:px-4 focus:py-3"
    >
      Aller au contenu
    </a>
  );
}
