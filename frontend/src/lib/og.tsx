import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND_COLORS } from "@/src/lib/site";

export const OG_SIZE = { width: 1200, height: 630 };

const FONTS_DIR = join(process.cwd(), "src/app/fonts");

const DISPLAY_FONT = { name: "Big Shoulders", weight: 900 } as const;
const BODY_FONT = { name: "JetBrains Mono", weight: 500 } as const;

/** Options d'ImageResponse avec les polices du site, en TrueType : Satori ne lit pas le woff2. */
export async function ogOptions(size: { width: number; height: number }) {
  const [display, body] = await Promise.all([
    readFile(join(FONTS_DIR, "big-shoulders/900.ttf")),
    readFile(join(FONTS_DIR, "jetbrains-mono/500.ttf")),
  ]);
  return {
    ...size,
    fonts: [
      { ...DISPLAY_FONT, data: display, style: "normal" as const },
      { ...BODY_FONT, data: body, style: "normal" as const },
    ],
  };
}

const display = { fontFamily: DISPLAY_FONT.name, fontWeight: DISPLAY_FONT.weight } as const;
const body = { fontFamily: BODY_FONT.name, fontWeight: BODY_FONT.weight } as const;

/** Pastille « OM » de l'en-tête, réutilisée pour les icônes. */
export function BrandMark({ size }: { size: number }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_COLORS.accent,
        color: BRAND_COLORS.ink,
        fontSize: size * 0.6,
        ...display,
      }}
    >
      OM
    </div>
  );
}

interface MatchCardProps {
  kicker: string;
  home: string;
  away: string;
  footer: string;
}

/** Affiche « Domicile contre Extérieur » façon programme de match. */
export function MatchCard({ kicker, home, away, footer }: MatchCardProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 64,
        background: BRAND_COLORS.paper,
        color: BRAND_COLORS.ink,
        borderTop: `24px solid ${BRAND_COLORS.ink}`,
        ...body,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 72,
              height: 72,
              background: BRAND_COLORS.accent,
              fontSize: 44,
              ...display,
            }}
          >
            OM
          </div>
          <span style={{ fontSize: 52, ...display }}>Analytics</span>
        </div>
        <span style={{ textTransform: "uppercase", letterSpacing: 2, opacity: 0.7 }}>{kicker}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", lineHeight: 0.9 }}>
        <span style={{ fontSize: 150, textTransform: "uppercase", ...display }}>{home}</span>
        <span style={{ fontSize: 32, opacity: 0.6, margin: "12px 0" }}>contre</span>
        <span style={{ fontSize: 150, textTransform: "uppercase", color: BRAND_COLORS.accent, ...display }}>{away}</span>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          borderTop: `4px solid ${BRAND_COLORS.ink}`,
          paddingTop: 20,
          fontSize: 26,
        }}
      >
        <span>{footer}</span>
        <span style={{ fontSize: 40, textTransform: "uppercase", ...display }}>Droit au but.</span>
      </div>
    </div>
  );
}

/** Carte par défaut quand aucun match n'est programmé. */
export function DefaultCard({ subtitle }: { subtitle: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 64,
        background: BRAND_COLORS.ink,
        color: BRAND_COLORS.paper,
        ...body,
      }}
    >
      <div style={{ display: "flex", fontSize: 200, lineHeight: 0.9, textTransform: "uppercase", ...display }}>
        <span>OM</span>
        <span style={{ color: BRAND_COLORS.accent, marginLeft: 36 }}>Analytics</span>
      </div>
      <span style={{ fontSize: 32, marginTop: 32, opacity: 0.8 }}>{subtitle}</span>
    </div>
  );
}

const PARIS_TZ = "Europe/Paris";

export function formatKickoff(date: Date, timeTbd = false): string {
  const day = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: PARIS_TZ,
  }).format(date);
  if (timeTbd) return `${day} · horaire à confirmer`;
  const hour = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: PARIS_TZ }).format(date);
  return `${day} · ${hour}`;
}
