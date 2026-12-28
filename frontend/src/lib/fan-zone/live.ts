"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/src/lib/supabase/client";

/** Table suivie en direct. Une suppression ne transmet que la clé de la ligne, et ne se filtre pas. */
export interface LiveTable {
  table: string;
  event?: "INSERT" | "UPDATE" | "DELETE";
  filter?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- les lignes ne sont pas typées par le client Supabase
export type LiveChange = RealtimePostgresChangesPayload<Record<string, any>>;

/**
 * Suit des tables en direct. Le direct ne rejoue pas ce qui a changé avant l'abonnement ou pendant une coupure :
 * `onReady` est donc appelé à chaque connexion établie, pour relire l'état. RLS s'applique aux lignes transmises.
 *
 * @param tables liste stable d'un rendu à l'autre (constante ou `useMemo`).
 * @returns vrai pendant une coupure.
 */
export function useLiveChannel(
  name: string,
  tables: readonly LiveTable[],
  onChange: (change: LiveChange) => void,
  onReady: () => void,
): boolean {
  const [reconnecting, setReconnecting] = useState(false);
  const handleChange = useEffectEvent(onChange);
  const handleReady = useEffectEvent(onReady);

  useEffect(() => {
    const supabase = createClient();
    // `wait` : « SUBSCRIBED » n'arrive qu'une fois les changements réellement suivis par la base.
    const channel = supabase.channel(name, { config: { postgres_changes_options: { wait: true } } });
    for (const { table, event = "*", filter } of tables) {
      channel.on("postgres_changes", { event: event as "*", schema: "public", table, filter }, (change) => handleChange(change));
    }
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setReconnecting(false);
        handleReady();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setReconnecting(true);
      }
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [name, tables]);

  return reconnecting;
}

const COALESCE_MS = 150;

/** Regroupe les demandes rapprochées : `run` part une seule fois, peu après la première. */
export function useCoalesced(run: () => void): () => void {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(run);

  useEffect(() => {
    latest.current = run;
  });
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  return useCallback(() => {
    timer.current ??= setTimeout(() => {
      timer.current = null;
      latest.current();
    }, COALESCE_MS);
  }, []);
}
