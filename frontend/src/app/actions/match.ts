"use server";

import { revalidateTag, revalidatePath } from "next/cache";
import { upsertMatchCustomization } from "@om/db";
import { getDb } from "@/src/lib/db";
import { requireAdmin } from "@/src/lib/admin/permissions";
import type { MatchLineups } from "@/src/lib/types/lineup";
import { readOverrides, type EditorialOverrides } from "@/src/lib/data/match-preview";

/** Enregistre les seules équipes corrigées par le staff : l'autre continue de suivre la source. */
export async function saveMatchLineupAction(
  matchId: number,
  customLineup: Partial<MatchLineups>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    await upsertMatchCustomization(getDb(), matchId, {
      customLineup: customLineup as unknown as Record<string, unknown>,
    });

    revalidateTag("lineups", { expire: 0 });
    revalidatePath(`/simulation/${matchId}`);
    revalidatePath("/simulation");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur lors de la sauvegarde de la composition.",
    };
  }
}

export async function resetMatchLineupAction(
  matchId: number,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    await upsertMatchCustomization(getDb(), matchId, {
      customLineup: null,
    });

    revalidateTag("lineups", { expire: 0 });
    revalidatePath(`/simulation/${matchId}`);
    revalidatePath("/simulation");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur lors de la réinitialisation.",
    };
  }
}

/** Enregistre uniquement les champs réécrits : les autres continuent de suivre les données. */
export async function saveMatchEditorialAction(
  matchId: number,
  changes: EditorialOverrides,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const customEditorial = readOverrides(changes as Record<string, unknown>) as Record<string, unknown>;
    await upsertMatchCustomization(getDb(), matchId, {
      customEditorial: Object.keys(customEditorial).length > 0 ? customEditorial : null,
    });

    revalidateTag("match-preview", { expire: 0 });
    revalidatePath(`/simulation/${matchId}`);
    revalidatePath("/simulation");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur lors de la sauvegarde du texte.",
    };
  }
}

export async function resetMatchEditorialAction(
  matchId: number,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    await upsertMatchCustomization(getDb(), matchId, {
      customEditorial: null,
    });

    revalidateTag("match-preview", { expire: 0 });
    revalidatePath(`/simulation/${matchId}`);
    revalidatePath("/simulation");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur lors de la réinitialisation.",
    };
  }
}
