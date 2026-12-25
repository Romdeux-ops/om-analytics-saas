import { CopyLinkButton } from "@/src/components/calendrier/CopyLinkButton";
import { SITE_URL } from "@/src/lib/site";

/** Abonnement au calendrier : l'agenda relit l'adresse et corrige les horaires tout seul, contrairement à un fichier importé. */
export function CalendarSubscription() {
  const feedUrl = new URL("/calendrier/om.ics", SITE_URL).toString();
  // webcal:// ouvre l'agenda de l'appareil et propose l'abonnement.
  const webcalUrl = feedUrl.replace(/^https?:/, "webcal:");
  const googleUrl = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`;

  return (
    <section
      aria-labelledby="agenda-om"
      className="mb-14 flex flex-col gap-5 border-t-[6px] border-ink pt-3 md:flex-row md:items-end md:justify-between md:gap-10"
    >
      <div>
        <h2 id="agenda-om" className="display text-3xl text-ink md:text-4xl">
          L&apos;OM dans ton téléphone
        </h2>
        <p className="editorial mt-2 max-w-xl text-lg leading-snug text-ink/70">
          Tous les matchs dans ton agenda, avec un lien vers ton prono. Les horaires se mettent à jour tout seuls, au
          rythme de ton application.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3 md:justify-end">
        <a
          href={webcalUrl}
          className="stamp pressable inline-flex items-center border border-ink bg-accent px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.12em] text-on-accent"
        >
          Ajouter à mon agenda
        </a>
        <a
          href={googleUrl}
          target="_blank"
          rel="noreferrer"
          className="label border-b-2 border-ink pb-0.5 hover:border-accent"
        >
          Google Agenda
        </a>
        <CopyLinkButton url={feedUrl}>Copier l&apos;adresse</CopyLinkButton>
      </div>
    </section>
  );
}
