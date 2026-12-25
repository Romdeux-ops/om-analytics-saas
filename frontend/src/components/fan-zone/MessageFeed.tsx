"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/src/lib/supabase/client";
import { useAuth } from "@/src/components/auth/AuthProvider";
import { fetchMessagesPageClient } from "@/src/lib/fan-zone/queries.client";
import { aggregateLikes, aggregateReactions, mapMessageRow } from "@/src/lib/fan-zone/message-enrichment";
import { MessageCard } from "@/src/components/fan-zone/MessageCard";
import { MessageComposer } from "@/src/components/fan-zone/MessageComposer";
import { Button } from "@/src/components/ui/Button";
import type { MessageView, PostedMessage, ProfileView } from "@/src/lib/fan-zone/types";

function sortFeedMessages(msgs: MessageView[]): MessageView[] {
  return [...msgs].sort((a, b) => {
    const pinA = a.is_pinned ? 1 : 0;
    const pinB = b.is_pinned ? 1 : 0;
    if (pinA !== pinB) return pinB - pinA;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

interface MessageFeedProps {
  roomId: number;
  initialMessages: MessageView[];
  initialCursor: string | null;
}

export function MessageFeed({ roomId, initialMessages, initialCursor }: MessageFeedProps) {
  const supabase = useMemo(() => createClient(), []);
  const { user } = useAuth();
  const [messages, setMessages] = useState<MessageView[]>(initialMessages);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [liveRepliesByParent, setLiveRepliesByParent] = useState<Record<number, MessageView[]>>({});

  /** Messages et réponses supprimés pendant la visite, ici ou par un autre administrateur. */
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<number>>(new Set());

  const messagesRef = useRef(initialMessages);
  const profileCacheRef = useRef(new Map<string, ProfileView>());
  const pendingEngagementRef = useRef(new Set<number>());
  const engagementTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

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

  const buildReplyView = useCallback(
    async (row: {
      id: number;
      room_id: number;
      user_id: string;
      content: string;
      created_at: string;
      parent_id: number;
    }): Promise<MessageView> => {
      const profile = await fetchProfile(row.user_id);
      return mapMessageRow(
        {
          id: row.id,
          room_id: row.room_id,
          parent_id: row.parent_id,
          user_id: row.user_id,
          content: row.content,
          created_at: row.created_at,
        },
        new Map([[profile.id, profile]]),
      );
    },
    [fetchProfile],
  );

  const handleNewRow = useCallback(
    async (row: {
      id: number;
      room_id: number;
      user_id: string;
      content: string;
      created_at: string;
      parent_id?: number | null;
    }) => {
      if (row.room_id !== roomId) return;

      if (row.parent_id != null) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === row.parent_id ? { ...m, reply_count: m.reply_count + 1 } : m,
          ),
        );

        const reply = await buildReplyView({
          ...row,
          parent_id: row.parent_id,
        });

        setLiveRepliesByParent((prev) => ({
          ...prev,
          [row.parent_id!]: [...(prev[row.parent_id!] ?? []), reply],
        }));
        return;
      }

      const profile = await fetchProfile(row.user_id);
      const newMessage: MessageView = {
        id: row.id,
        room_id: row.room_id,
        parent_id: null,
        user_id: row.user_id,
        content: row.content,
        created_at: row.created_at,
        profile,
        like_count: 0,
        user_liked: false,
        reactions: [],
        user_reaction: null,
        reaction_ids: [],
        reply_count: 0,
        is_pinned: false,
      };

      setMessages((prev) => {
        if (prev.some((m) => m.id === newMessage.id)) return prev;
        if (
          prev.some(
            (m) => m.pending && m.content === newMessage.content && m.user_id === newMessage.user_id,
          )
        ) {
          return prev.map((m) =>
            m.pending && m.content === newMessage.content ? newMessage : m,
          );
        }
        return [newMessage, ...prev];
      });
    },
    [roomId, fetchProfile, buildReplyView],
  );

  const refreshMessageEngagement = useCallback(
    async (messageId: number) => {
      const [{ data: reactionRows }, { data: likeRows }] = await Promise.all([
        supabase
          .from("message_reactions")
          .select("id, message_id, emoji, user_id")
          .eq("message_id", messageId),
        supabase.from("message_likes").select("message_id, user_id").eq("message_id", messageId),
      ]);

      const engagement = {
        ...aggregateReactions(reactionRows ?? [], [messageId], user?.id).get(messageId),
        ...aggregateLikes(likeRows ?? [], [messageId], user?.id).get(messageId),
      };

      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, ...engagement } : m)),
      );
    },
    [supabase, user],
  );

  const scheduleEngagementRefresh = useCallback(
    (messageId: number) => {
      if (!messagesRef.current.some((m) => m.id === messageId)) return;

      pendingEngagementRef.current.add(messageId);
      if (engagementTimerRef.current) clearTimeout(engagementTimerRef.current);

      engagementTimerRef.current = setTimeout(async () => {
        const ids = [...pendingEngagementRef.current];
        pendingEngagementRef.current.clear();
        await Promise.all(ids.map((id) => refreshMessageEngagement(id)));
      }, 150);
    },
    [refreshMessageEngagement],
  );

  const handleMessageDeleted = useCallback((messageId: number) => {
    setDeletedIds((prev) => new Set(prev).add(messageId));
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel(`room-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          handleNewRow(payload.new as Parameters<typeof handleNewRow>[0]);
        },
      )
      // Supabase ne filtre pas les suppressions par salon : un identifiant inconnu est sans effet.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        if (payload.old.id) handleMessageDeleted(payload.old.id);
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_reactions",
        },
        (payload) => {
          // Une suppression ne transmet que la clé de la ligne : ici, l'identifiant de la réaction.
          const messageId =
            payload.eventType === "DELETE"
              ? messagesRef.current.find((m) => m.reaction_ids.includes(payload.old.id))?.id
              : payload.new.message_id;
          if (messageId) scheduleEngagementRefresh(messageId);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_likes",
        },
        (payload) => {
          const { message_id } = payload.eventType === "DELETE" ? payload.old : payload.new;
          if (message_id) scheduleEngagementRefresh(message_id);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setReconnecting(false);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setReconnecting(true);
        }
      });

    return () => {
      if (engagementTimerRef.current) clearTimeout(engagementTimerRef.current);
      supabase.removeChannel(channel);
    };
  }, [roomId, supabase, handleNewRow, handleMessageDeleted, scheduleEngagementRefresh]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await fetchMessagesPageClient(roomId, cursor);
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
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

  function handleMessagePinned(messageId: number, pinned: boolean) {
    setMessages((prev) =>
      sortFeedMessages(
        prev.map((m) => ({
          ...m,
          is_pinned: m.id === messageId ? pinned : pinned ? false : m.is_pinned,
        })),
      ),
    );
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
              liveReplies={liveRepliesByParent[message.id]}
              deletedIds={deletedIds}
              onDeleted={handleMessageDeleted}
              onPinned={handleMessagePinned}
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

