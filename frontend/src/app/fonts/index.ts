import localFont from "next/font/local";

/**
 * Polices du site, servies depuis le dépôt : le build ne dépend d'aucun service externe.
 * Fichiers de Google Fonts, sous licence SIL OFL 1.1 (voir OFL.txt dans chaque dossier).
 *
 * Big Shoulders et JetBrains Mono sont des polices variables : un fichier couvre toutes les graisses.
 * Chaque graisse reste déclarée à part, sinon une valeur intermédiaire (600) changerait de rendu.
 *
 * Les compléments (latin étendu, grec) ne sont téléchargés que si la page contient un caractère
 * de leur `unicode-range`. Next exige des valeurs littérales, d'où les plages répétées.
 */
const bigShoulders = localFont({
  src: [
    { path: "./big-shoulders/latin.woff2", weight: "700" },
    { path: "./big-shoulders/latin.woff2", weight: "800" },
    { path: "./big-shoulders/latin.woff2", weight: "900" },
  ],
  variable: "--font-display-face",
  display: "swap",
  adjustFontFallback: false,
});

const bigShouldersExt = localFont({
  src: [
    { path: "./big-shoulders/latin-ext.woff2", weight: "700" },
    { path: "./big-shoulders/latin-ext.woff2", weight: "800" },
    { path: "./big-shoulders/latin-ext.woff2", weight: "900" },
  ],
  variable: "--font-display-ext-face",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const jetbrainsMono = localFont({
  src: [
    { path: "./jetbrains-mono/latin.woff2", weight: "400" },
    { path: "./jetbrains-mono/latin.woff2", weight: "500" },
    { path: "./jetbrains-mono/latin.woff2", weight: "700" },
  ],
  variable: "--font-mono-face",
  display: "swap",
  // Déclarée dans globals.css : l'ajustement calculé par Next réduirait les flèches et symboles de 2 %.
  adjustFontFallback: false,
  fallback: ["JetBrains Mono Fallback"],
});

const jetbrainsMonoExt = localFont({
  src: [
    { path: "./jetbrains-mono/latin-ext.woff2", weight: "400" },
    { path: "./jetbrains-mono/latin-ext.woff2", weight: "500" },
    { path: "./jetbrains-mono/latin-ext.woff2", weight: "700" },
  ],
  variable: "--font-mono-ext-face",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const jetbrainsMonoGreek = localFont({
  src: [
    { path: "./jetbrains-mono/greek.woff2", weight: "400" },
    { path: "./jetbrains-mono/greek.woff2", weight: "500" },
    { path: "./jetbrains-mono/greek.woff2", weight: "700" },
  ],
  variable: "--font-mono-greek-face",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [
    { prop: "unicode-range", value: "U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF" },
  ],
});

const instrumentSerif = localFont({
  src: [
    { path: "./instrument-serif/latin.woff2", weight: "400", style: "normal" },
    { path: "./instrument-serif/latin-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-serif-face",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const instrumentSerifExt = localFont({
  src: [
    { path: "./instrument-serif/latin-ext.woff2", weight: "400", style: "normal" },
    { path: "./instrument-serif/latin-ext-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-serif-ext-face",
  display: "swap",
  adjustFontFallback: false,
  preload: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

/** Classes à poser sur <body> ; les familles sont assemblées dans globals.css. */
export const fontVariables = [
  bigShoulders,
  bigShouldersExt,
  jetbrainsMono,
  jetbrainsMonoExt,
  jetbrainsMonoGreek,
  instrumentSerif,
  instrumentSerifExt,
]
  .map((font) => font.variable)
  .join(" ");
