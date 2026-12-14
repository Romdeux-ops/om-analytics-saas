/** Formes françaises d'un club dans une phrase : « l'OM », « du Havre », « au PSG »… */
export interface ClubForms {
  /** Sujet ou complément direct : « l'OM », « Lyon », « le PSG ». */
  name: string;
  /** Avec « de » : « de l'OM », « de Lyon », « du PSG », « d'Angers ». */
  de: string;
  /** Avec « à » : « à l'OM », « à Lyon », « au PSG ». */
  a: string;
}

const withLe = (label: string): ClubForms => ({ name: `le ${label}`, de: `du ${label}`, a: `au ${label}` });

const FORMS: Record<string, ClubForms> = {
  Marseille: { name: "l'OM", de: "de l'OM", a: "à l'OM" },
  "Paris-SG": withLe("PSG"),
  "Paris FC": withLe("Paris FC"),
  "Le Havre": { name: "Le Havre", de: "du Havre", a: "au Havre" },
  "Le Mans": { name: "Le Mans", de: "du Mans", a: "au Mans" },
  Celta: withLe("Celta"),
  Celtic: withLe("Celtic"),
  "Sturm Graz": withLe("Sturm Graz"),
  Leverkusen: withLe("Bayer Leverkusen"),
  "Levski Sofia": withLe("Levski Sofia"),
  "Union St.-Gilloise": { name: "l'Union Saint-Gilloise", de: "de l'Union Saint-Gilloise", a: "à l'Union Saint-Gilloise" },
  Olympiacos: { name: "l'Olympiacos", de: "de l'Olympiacos", a: "à l'Olympiacos" },
};

export function clubForms(team: string): ClubForms {
  const known = FORMS[team];
  if (known) return known;
  const elides = /^[aeiouyàâéèêëîïôöûü]/i.test(team);
  return { name: team, de: elides ? `d'${team}` : `de ${team}`, a: `à ${team}` };
}

/** Nom dans un intitulé d'affiche, sans article : « OM », « PSG », « Le Havre ». */
export function clubLabel(team: string): string {
  return clubForms(team).name.replace(/^l'|^le /, "");
}

/** « de Neal Maupay », « d'Amine Gouiri », « d'Europa League ». */
export function withDe(name: string): string {
  return /^[aeiouyàâéèêëîïôöûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${Math.abs(n) >= 2 ? pluralForm : singular}`;
}

/** Ordinal : « 1er » / « 1re », « 2e »… */
export function ordinal(n: number, feminine = false): string {
  return n === 1 ? (feminine ? "1re" : "1er") : `${n}e`;
}

/** Nombre à une décimale au plus, avec la virgule française. */
export function decimal(n: number, digits = 1): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

/** « a, b et c » */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

export function longDate(iso: string, withYear = true): string {
  const text = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" as const } : {}),
    timeZone: "Europe/Paris",
  }).format(new Date(iso));
  return text.replace(/^1 /, "1er ");
}
