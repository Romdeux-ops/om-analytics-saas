/**
 * Sources affichées au bas de chaque page. La phrase anglaise est exigée mot pour mot par football-data.org
 * (article 7.1 de ses conditions) : ne pas la traduire ni la passer en capitales. Voir docs/sources-de-donnees.md.
 */
export function SourceCredits() {
  return (
    <footer className="mt-12 border-t border-ink/25 pt-3 text-[11px] leading-relaxed text-ink/70">
      <p lang="en">Football data provided by the Football-Data.org API</p>
      <p>
        Europa League, Coupe de France, compositions, buteurs et statistiques : ESPN. Historique de la Ligue 1 :
        football-data.co.uk. Titres de presse : La Provence et Foot Mercato, avec un lien vers chaque article.
      </p>
    </footer>
  );
}
