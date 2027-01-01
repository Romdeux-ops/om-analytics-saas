import type { ReactNode } from "react";
import type { NewsCategory, NewsPoster } from "@/src/lib/types/news";
import { cn } from "@/src/lib/ui/cn";

/**
 * Les illustrations de la rubrique d'actualité, dessinées en code : ni photo, ni logo de club ou de journal.
 * Toutes décoratives : le titre de l'article dit déjà ce qu'elles évoquent.
 */

/** `tall` : la grande actu, dont l'illustration remplit la hauteur de la colonne. */
type ArtSize = "tall" | "small";

const FRAME: Record<ArtSize, string> = {
  tall: "min-h-64 flex-1",
  small: "aspect-video",
};

/** Terrain au trait, dans un repère de 320 × 88. */
function PitchLines({ strokeWidth = 1.5 }: { strokeWidth?: number }) {
  return (
    <g fill="none" stroke="currentColor" strokeWidth={strokeWidth}>
      <rect x="1" y="1" width="318" height="86" />
      <line x1="160" y1="1" x2="160" y2="87" />
      <circle cx="160" cy="44" r="16" />
      <rect x="1" y="22" width="42" height="44" />
      <rect x="277" y="22" width="42" height="44" />
    </g>
  );
}

/** Affiche d'une actu du site : l'OM toujours en bleu, sinon le premier mot. */
export function PosterArt({ poster, size }: { poster: NewsPoster; size: ArtSize }) {
  const small = size === "small";
  const omLast = poster.bottom === "OM";
  const word = (text: string, accent: boolean) => (
    <p
      className={cn("display max-w-full overflow-x-clip whitespace-nowrap leading-[0.86]", accent && "text-accent-inverse")}
      // Taille calée sur le cadre : un mot long rétrécit au lieu de déborder.
      style={{ fontSize: `min(7.5rem, ${small ? 27 : 20}cqh, ${Math.round(150 / Math.max(text.length, 4))}cqi)` }}
    >
      {text}
    </p>
  );
  return (
    <div
      aria-hidden="true"
      className={cn(
        "ink-block flex flex-col justify-between border border-ink [container-type:size]",
        small ? "gap-1 p-3" : "gap-3 p-4 md:p-5",
        FRAME[size],
      )}
    >
      <p className="label truncate text-paper/60">{poster.kicker}</p>
      <div className="min-w-0">
        {word(poster.top, !omLast)}
        <p className={cn("editorial leading-none text-paper/75", small ? "my-0.5 text-lg" : "my-1 text-2xl md:text-3xl")}>{poster.link}</p>
        {word(poster.bottom, omLast)}
      </div>
      {poster.pitch && !small && (
        <svg viewBox="0 0 320 88" className="min-h-0 w-full flex-1 text-paper/40">
          <PitchLines />
        </svg>
      )}
      <p className="label truncate text-paper/60">{poster.line}</p>
    </div>
  );
}

/** Repère des dessins de presse : 320 × `h`. Ce qui dépasse reste visible dans les marges du cadre, puis est coupé. */
interface Drawing {
  h: number;
}

const ACCENT = "var(--art-accent)";
const GROUND = "var(--art-ground)";

/** Mot de largeur imposée, donc identique même avant le chargement de la police. */
function Word({ children, x = 160, y, width, size, fill = "currentColor" }: { children: string; x?: number; y: number; width: number; size: number; fill?: string }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      textLength={width}
      lengthAdjust="spacingAndGlyphs"
      fontSize={size}
      fill={fill}
      className="font-display font-black"
    >
      {children}
    </text>
  );
}

// ------------------------------------------------------------------ Mercato : la fiche de transfert et son tampon
function Stamp({ y, scale = 1, angle = -10 }: { y: number; scale?: number; angle?: number }) {
  return (
    <g transform={`translate(160 ${y}) rotate(${angle}) scale(${scale})`} color={ACCENT}>
      <rect x="-104" y="-34" width="208" height="68" fill={GROUND} stroke="currentColor" strokeWidth="6" />
      <rect x="-95" y="-25" width="190" height="50" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <Word x={0} y={2} width={172} size={44}>
        MERCATO
      </Word>
    </g>
  );
}

function TransferSheet({ h }: Drawing) {
  const lines = Array.from({ length: Math.floor((h - 60) / 26) }, (_, i) => 62 + i * 26);
  return (
    <>
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d={`M44 ${h + 400}V16H276V${h + 400}`} />
        <path d="M44 40H276" strokeWidth="6" />
        {lines.map((y, i) => (
          <path key={y} d={`M60 ${y}H${i % 2 ? 210 : 260}`} opacity="0.5" />
        ))}
      </g>
      <Stamp y={h / 2 + 14} />
    </>
  );
}

function BigStamp({ h }: Drawing) {
  return (
    <>
      <g stroke="currentColor" strokeWidth="1.5" opacity="0.35">
        {Array.from({ length: 40 }, (_, i) => (
          <path key={i} d={`M-300 ${-200 + i * 20}H620`} />
        ))}
      </g>
      <Stamp y={h / 2} scale={1.42} angle={-14} />
    </>
  );
}

function TransferArrows({ h }: Drawing) {
  const arrow = "M-128 -13H70V-34L128 0L70 34V13H-128Z";
  return (
    <>
      <path d={arrow} transform={`translate(160 ${h / 2 - 52})`} fill="currentColor" />
      <path d={arrow} transform={`translate(160 ${h / 2 + 52}) rotate(180)`} fill={ACCENT} />
      <Word y={h / 2 + 1} width={256} size={42}>
        MERCATO
      </Word>
    </>
  );
}

// ------------------------------------------------------------------ Match : le terrain, et le mot en énorme
function FullPitch({ h }: Drawing) {
  return (
    <>
      <g transform={`translate(8 12) scale(0.95 ${(h - 24) / 88})`} opacity="0.55">
        <PitchLines strokeWidth={2} />
      </g>
      <rect x="14" y={h * 0.21} width="292" height={h * 0.58} fill={GROUND} />
      <Word y={h / 2 + 3} width={284} size={h * 0.66}>
        MATCH
      </Word>
    </>
  );
}

function CentreCircle({ h }: Drawing) {
  return (
    <>
      <g fill="none" stroke="currentColor" strokeWidth="3">
        <path d={`M-300 ${h * 0.36}H620`} />
        <circle cx="160" cy={h * 0.36} r={h * 0.52} />
      </g>
      <circle cx="160" cy={h * 0.36} r="9" fill={ACCENT} />
      <rect x="-400" y={h - 88} width="1120" height="488" fill={GROUND} />
      <Word y={h - 42} width={300} size={92}>
        MATCH
      </Word>
    </>
  );
}

function PenaltyArea({ h }: Drawing) {
  return (
    <>
      <g transform={`translate(0 ${h})`} fill="none" stroke="currentColor" strokeWidth="3">
        <path d="M-300 -8H620M48 -8V-84H272V-8M112 -8V-38H208V-8M124 -84A44 44 0 0 1 196 -84" />
        <circle cx="160" cy="-60" r="5" fill={ACCENT} stroke="none" />
      </g>
      <Word y={(h - 104) / 2 + 3} width={300} size={h - 104}>
        MATCH
      </Word>
    </>
  );
}

// ------------------------------------------------------------------ Infirmerie : la croix, à l'encre (le rouge est réservé au direct)
const cross = (x: number, y: number, r: number) => {
  const a = r / 3;
  return `M${x - a} ${y - r}h${2 * a}v${r - a}h${r - a}v${2 * a}h${a - r}v${r - a}h${-2 * a}v${a - r}h${a - r}v${-2 * a}h${r - a}z`;
};

function BigCross({ h }: Drawing) {
  return <path d={cross(160, h / 2, h * 0.41)} fill="currentColor" />;
}

function CroppedCross({ h }: Drawing) {
  return (
    <>
      <path d={cross(244, h * 0.56, h * 0.72)} fill="currentColor" />
      <path d={cross(52, 52, 26)} fill={ACCENT} />
    </>
  );
}

function CrossSheet({ h }: Drawing) {
  const rows = Math.round(h / 60);
  return Array.from({ length: rows * 5 }, (_, i) => {
    const [col, row] = [i % 5, Math.floor(i / 5)];
    const marked = col === 3 && row === Math.floor(rows / 2);
    return (
      <path
        key={i}
        d={cross(40 + col * 60, (h / rows) * (row + 0.5), 20)}
        fill={marked ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
      />
    );
  });
}

// ------------------------------------------------------------------ Club : l'écharpe
function Scarf({ h }: Drawing) {
  const [top, bottom] = [h / 2 - 62, h / 2 + 62];
  return (
    <>
      <path d={`M-400 ${top}H720M-400 ${bottom}H720`} stroke="currentColor" strokeWidth="6" />
      <path d={`M-400 ${top + 13}H720M-400 ${bottom - 13}H720`} stroke={ACCENT} strokeWidth="10" />
      <Word y={h / 2 + 2} width={168} size={92}>
        OM
      </Word>
    </>
  );
}

function HangingScarf({ h }: Drawing) {
  const end = h - 34;
  return (
    <>
      <path d={`M62 -400H258V${end}H62Z`} fill="currentColor" />
      <path d={`M62 ${end - 16}H258`} stroke={ACCENT} strokeWidth="12" />
      <g stroke="currentColor" strokeWidth="5">
        {Array.from({ length: 15 }, (_, i) => (
          <path key={i} d={`M${65 + i * 13.57} ${end}v20`} />
        ))}
      </g>
      <Word y={(end - 22) / 2 + 3} width={156} size={104} fill={GROUND}>
        OM
      </Word>
    </>
  );
}

function ScarfRows({ h }: Drawing) {
  return (
    <g transform={`rotate(-12 160 ${h / 2})`}>
      {[-3, -2, -1, 0, 1, 2, 3].map((row) => {
        const y = h / 2 + row * 74;
        const filled = row === 0;
        return (
          <g key={row}>
            {filled && <rect x="-400" y={y - 37} width="1120" height="74" fill={ACCENT} />}
            {[-2, -1, 0, 1, 2].map((col) => (
              <Word key={col} x={160 + col * 122 + (row % 2 ? 61 : 0)} y={y + 2} width={98} size={62} fill={filled ? "var(--on-accent)" : "currentColor"}>
                OM
              </Word>
            ))}
          </g>
        );
      })}
    </g>
  );
}

const DRAWINGS: Record<NewsCategory, ((props: Drawing) => ReactNode)[]> = {
  mercato: [TransferSheet, BigStamp, TransferArrows],
  match: [FullPitch, CentreCircle, PenaltyArea],
  blessure: [BigCross, CroppedCross, CrossSheet],
  club: [Scarf, HangingScarf, ScarfRows],
};

/** Vignette d'un article de presse. `variant` va de 0 à `ART_VARIANTS` - 1 : un dessin, sur papier ou sur encre. */
export function PressArt({ category, variant, size }: { category: NewsCategory; variant: number; size: ArtSize }) {
  const drawings = DRAWINGS[category];
  const Draw = drawings[variant % drawings.length];
  const onInk = variant >= drawings.length;
  const h = size === "tall" ? 300 : 180;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden border border-ink",
        onInk
          ? "bg-ink text-paper [--art-accent:var(--accent-inverse)] [--art-ground:var(--ink)]"
          : "bg-paper-2 text-ink [--art-accent:var(--accent)] [--art-ground:var(--paper-2)]",
        FRAME[size],
      )}
    >
      <svg viewBox={`0 0 320 ${h}`} overflow="visible" className="absolute inset-0 h-full w-full">
        <Draw h={h} />
      </svg>
    </div>
  );
}
