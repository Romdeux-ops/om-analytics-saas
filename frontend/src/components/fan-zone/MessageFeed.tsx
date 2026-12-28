"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { createClient } from "@/src/lib/supabase/client";
import { useAuth } from "@/src/components/auth/AuthProvider";
import { PAGE_SIZE } from "@/src/lib/fan-zone/constants";
import { useCoalesced, useLiveChannel, type LiveChange, type LiveTable } from "@/src/lib/fan-zone/live";
import { arrivedSince, idsOf, mergeById, rereadThreads, type Threads } from "@/src/lib/fan-zone/merge";
import {
  fetchEngagementClient,
  fetchMessageRepliesClient,
  fetchMessagesPageClient,
} from "@/src/lib/fan-zone/queries.client";
import { mapMessageRow, type MessageRow } from "@/src/lib/fan-zone/message-enrichment";
import { MessageCard } from "@/src/components/fan-zone/MessageCard";
import { MessageComposer } from "@/src/components/fan-zone/MessageComposer";
import { Button } from "@/src/components/ui/Button";
import type { MessageView, PostedMessage, ProfileView } from "@/src/lib/fan-zone/types";

const feedTables = (roomId: number): LiveTable[] => [
  { table: "messages", event: "INSERT", filter: `room_id=eq.${roomId}` },
  { table: "messages", event: "UPDATE", filter: `room_id=eq.${roomId}` },
  { table: "messages", event: "DELETE" },
  { table: "message_reactions" },
  { table: "message_likes" },
];

interface MessageFeedProps {
  roomId: number;
  initialMessages: MessageView[];
  initialCursor: string | null;
}

export function MessageFeed({ roomId, initialMessages, initialCursor }: MessageFeedProps) {
  const supabase = useMemo(() => createClient(), []);
  const { user } = useAuth();
  const [messages, setMessages] = useState<MessageView[]>(initialMessages);
  const [threads, setThreads] = useState<Threads<MessageView>>({});
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  /** Messages et réponses supprimés pendant la visite, ici ou par un autre administrateur. */
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<number>>(new Set());

  const profileCacheRef = useRef(new Map<string, ProfileView>());
  const staleEngagementRef = useRef(new Set<number>());
  const refreshRunRef = useRef(0);

  const fetchProfile = useCallback(
    async (userId: string): Promise<ProfileView> => {
      const cached = profileCacheRef.current.get(userId);
      if (cached) return cached;

      const { data } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .eq("id", userId)
        .single();

      const profile: ProfileView =
        data ?? {
          id: userId,
          display_name: userId.slice(0, 8),
          avatar_url: null,
        };

      profileCacheRef.current.set(userId, profile);
      return profile;
    },
    [supabase],
  );

  /** Relit tout ce qui est affiché : à chaque connexion au direct, et quand un épinglage change l'ordre du fil. */
  async function refresh() {
    const run = ++refreshRunRef.current;
    const known = idsOf(messages);
    try {
      const [page, updateThreads] = await Promise.all([
        fetchMessagesPageClient(roomId, undefined, Math.max(PAGE_SIZE, messages.length)),
        rereadThreads(threads, fetchMessageRepliesClient),
      ]);
      if (run !== refreshRunRef.current) return;
      setMessages((prev) => [...arrivedSince(prev, page.messages, known), ...page.messages]);
      setCursor(page.nextCursor);
      setThreads(updateThreads);
    } catch {
      // Lecture impossible : le fil affiché reste en place jusqu'à la prochaine relecture.
    }
  }

  /** Relit « j'aime », réactions et nombre de réponses des messages signalés, réponses dépliées comprises. */
  async function refreshEngagement() {
    const ids = [...staleEngagementRef.current];
    staleEngagementRef.current.clear();
    const fresh = await fetchEngagementClient(ids, user?.id);
    const update = (m: MessageView) => (fresh.has(m.id) ? { ...m, ...fresh.get(m.id) } : m);
    setMessages((prev) => prev.map(update));
    setThreads((prev) => Object.fromEntries(Object.entries(prev).map(([id, replies]) => [id, replies.map(update)])));
  }

  const requestRefresh = useCoalesced(() => void refresh());
  const requestEngagement = useCoalesced(() => void refreshEngagement());

  function markStale(ids: readonly number[]) {
    if (ids.length === 0) return;
    ids.forEach((id) => staleEngagementRef.current.add(id));
    requestEngagement();
  }

  async function handleNewRow(row: MessageRow) {
    if (row.parent_id != null && messages.some((m) => m.id === row.parent_id)) markStale([row.parent_id]);

    const profile = await fetchProfile(row.user_id);
    const message = mapMessageRow(row, new Map([[profile.id, profile]]));

    if (message.parent_id !== null) {
      const parentId = message.parent_id;
      // Fil replié : ses réponses seront lues à l'ouverture.
      setThreads((prev) => (prev[parentId] ? { ...prev, [parentId]: mergeById(prev[parentId], [message]) } : prev));
      return;
    }

    setMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) return prev;
      const isSent = (m: MessageView) => m.pending && m.content === message.content && m.user_id === message.user_id;
      return prev.some(isSent) ? prev.map((m) => (isSent(m) ? message : m)) : [message, ...prev];
    });
  }

  function handleMessageDeleted(messageId: number) {
    setDeletedIds((prev) => new Set(prev).add(messageId));
    if (messages.some((m) => m.id === messageId)) return;
    // Réponse d'un fil replié : le direct n'en donne que l'identifiant, sans dire de quel fil elle vient.
    const parent = Object.entries(threads).find(([, replies]) => replies.some((r) => r.id === messageId));
    markStale(parent ? [Number(parent[0])] : messages.filter((m) => !m.pending).map((m) => m.id));
  }

  function handleChange(change: LiveChange) {
    if (change.table === "messages") {
      if (change.eventType === "INSERT") void handleNewRow(change.new as MessageRow);
      else if (change.eventType === "UPDATE") requestRefresh();
      else if (change.old.id) handleMessageDeleted(change.old.id);
      return;
    }

    const displayed = [...messages, ...Object.values(threads).flat()];
    const { id, message_id } = change.eventType === "DELETE" ? change.old : change.new;
    // Une réaction retirée ne transmet que son propre identifiant ; un « j'aime », celui du message.
    const target = displayed.find((m) => (message_id ? m.id === message_id : m.reaction_ids.includes(id)));
    if (target) markStale([target.id]);
  }

  const tables = useMemo(() => feedTables(roomId), [roomId]);
  const reconnecting = useLiveChannel(`room-${roomId}`, tables, handleChange, requestRefresh);

  async function loadReplies(messageId: number) {
    const replies = await fetchMessageRepliesClient(messageId);
    setThreads((prev) => ({ ...prev, [messageId]: replies }));
  }

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await fetchMessagesPageClient(roomId, cursor);
      setMessages((prev) => {
        const ids = idsOf(prev);
        const unique = page.messages.filter((m) => !ids.has(m.id));
        return [...prev, ...unique];
      });
      setCursor(page.nextCursor);
    } catch {
      setLoadMoreError("Impossible de charger plus de messages.");
    } finally {
      setLoadingMore(false);
    }
  }

  function handleOptimisticPost(message: MessageView) {
    setMessages((prev) => [message, ...prev]);
  }

  /** Le direct a pu livrer le message avant la réponse du serveur : on n'en garde qu'un. */
  function handlePosted(tempId: number, posted: PostedMessage) {
    setMessages((prev) =>
      prev.some((m) => m.id === posted.id)
        ? prev.filter((m) => m.id !== tempId)
        : prev.map((m) => (m.id === tempId ? { ...m, ...posted, pending: false } : m)),
    );
  }

  function handlePostError(tempId: number) {
    setMessages((prev) => prev.filter((m) => m.id !== tempId));
  }

  // Le message épinglé reste en tête, même quand un nouveau message arrive.
  const remaining = messages.filter((m) => !deletedIds.has(m.id));
  const visibleMessages = [...remaining.filter((m) => m.is_pinned), ...remaining.filter((m) => !m.is_pinned)];

  return (
    <div className="space-y-6">
      {reconnecting && (
        <p className="label border border-dashed border-ink px-3 py-2 text-center" role="status">
          Reconnexion au fil en cours…
        </p>
      )}

      <MessageComposer
        roomId={roomId}
        onOptimisticPost={handleOptimisticPost}
        onPosted={handlePosted}
        onPostError={handlePostError}
      />

      <div className="space-y-5" role="feed" aria-label="Fil de messages" aria-busy={loadingMore}>
        {visibleMessages.length === 0 ? (
          <div className="border-y border-ink py-10">
            <p className="display text-5xl text-ink/30">Le mur est vide.</p>
            <p className="editorial mt-2 text-lg text-ink/60">Soyez le premier à accrocher votre banderole.</p>
          </div>
        ) : (
          visibleMessages.map((message) => (
            <MessageCard
              key={message.id}
              message={message}
              roomId={roomId}
              replies={threads[message.id]?.filter((r) => !deletedIds.has(r.id))}
              onLoadReplies={loadReplies}
              onDeleted={handleMessageDeleted}
              onPinned={requestRefresh}
            />
          ))
        )}
      </div>

      {loadMoreError && (
        <p className="label text-center text-live-text" role="alert">
          {loadMoreError}
        </p>
      )}

      {cursor && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={loadMore} loading={loadingMore}>
            Remonter le fil ↓
          </Button>
        </div>
      )}
    </div>
  );
}
