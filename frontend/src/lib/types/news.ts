export type NewsCategory = "mercato" | "match" | "club" | "blessure";

/** Affiche dessinée d'une actu du site : un mot en grand, une liaison, un second mot en grand. */
export interface NewsPoster {
  kicker: string;
  top: string;
  link: string;
  bottom: string;
  line: string;
  /** Dessine un terrain sous les mots, quand l'actu parle d'une rencontre. */
  pitch: boolean;
}

interface NewsBase {
  id: string;
  title: string;
  category: NewsCategory;
  /** ISO 8601 */
  publishedAt: string;
  url: string;
  source: string;
}

/** Article d'un journal : seuls son titre et son lien sont repris. */
export interface PressNews extends NewsBase {
  kind: "press";
}

/** Actu écrite par le site à partir de ses données ; `url` est une page interne. */
export interface OwnNews extends NewsBase {
  kind: "own";
  excerpt: string;
  poster: NewsPoster;
}

export type NewsItem = PressNews | OwnNews;
