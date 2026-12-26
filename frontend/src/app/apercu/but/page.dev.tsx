import type { Metadata } from "next";
import { GoalPreview } from "./GoalPreview";

export const metadata: Metadata = { title: "Aperçu : but de l'OM", robots: { index: false } };

/** Outil de développement : revoir l'animation de but sans attendre un but. `.dev.tsx` : absent du site construit (next.config.ts). */
export default async function GoalPreviewPage({ searchParams }: { searchParams: Promise<{ match?: string }> }) {
  const { match } = await searchParams;
  return <GoalPreview matchId={Number(match) || 1} />;
}
