"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CompetitionTabs } from "@/src/components/classement/CompetitionTabs";
import type { TabDescriptor } from "@/src/components/classement/CompetitionTabs";
import { CardSkeleton } from "@/src/components/ui/CardSkeleton";
import { AdminToolbar } from "@/src/components/fan-zone/AdminToolbar";
import { GuestBanner } from "@/src/components/fan-zone/GuestBanner";
import { MessageFeed } from "@/src/components/fan-zone/MessageFeed";
import { DebateList } from "@/src/components/fan-zone/DebateList";
import { PollList } from "@/src/components/fan-zone/PollList";
import { useCoalesced, useLiveChannel, type LiveTable } from "@/src/lib/fan-zone/live";
import {
  fetchActiveRoomsClient,
  fetchRoomActivityClient,
  fetchRoomFeedClient,
} from "@/src/lib/fan-zone/queries.client";
import type { DebateView, MessageFeedPage, PollView, RoomView } from "@/src/lib/fan-zone/types";

interface RoomFeedData {
  messages: MessageFeedPage;
  polls: PollView[];
  debates: DebateView[];
}

interface FanZoneViewProps {
  rooms: RoomView[];
  initialFeed: RoomFeedData;
  defaultSlug: string;
}

const ROOM_TABLES: LiveTable[] = [{ table: "rooms" }];

const namesOf = (rooms: readonly RoomView[]) => rooms.map((r) => r.name).join("\n");

const emptyFeed = (): RoomFeedData => ({
  messages: { messages: [], nextCursor: null },
  polls: [],
  debates: [],
});

export function FanZoneView({ rooms: initialRooms, initialFeed, defaultSlug }: FanZoneViewProps) {
  const router = useRouter();
  const [rooms, setRooms] = useState(initialRooms);
  const [selectedSlug, setSelectedSlug] = useState(defaultSlug);
  /** Par identifiant : un salon supprimé puis recréé peut reprendre la même adresse. */
  const [feeds, setFeeds] = useState<Record<number, RoomFeedData>>(() => {
    const room = initialRooms.find((r) => r.slug === defaultSlug);
    return room ? { [room.id]: initialFeed } : {};
  });
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const loadedIdsRef = useRef(new Set(Object.keys(feeds).map(Number)));
  const refreshRunRef = useRef(0);

  const tabs: TabDescriptor<string>[] = useMemo(
    () =>
      rooms.map((room) => ({
        id: room.slug,
        label: room.name,
        shortLabel: room.name.split(" ")[0] ?? room.slug,
        season: room.description ?? "Salon",
      })),
    [rooms],
  );

  const loadRoom = useCallback((room: RoomView, showLoading: boolean) => {
    if (loadedIdsRef.current.has(room.id)) return;

    loadedIdsRef.current.add(room.id);
    if (showLoading) setLoadingId(room.id);

    fetchRoomFeedClient(room.id)
      .then((feed) => {
        setFeeds((prev) => ({ ...prev, [room.id]: feed }));
      })
      .catch(() => {
        loadedIdsRef.current.delete(room.id);
      })
      .finally(() => {
        if (showLoading) {
          setLoadingId((current) => (current === room.id ? null : current));
        }
      });
  }, []);

  const withRoom = (slug: string, action: (room: RoomView) => void) => {
    const room = rooms.find((r) => r.slug === slug);
    if (room) action(room);
  };

  const selectedRoom = rooms.find((r) => r.slug === selectedSlug) ?? rooms[0];
  const feed = selectedRoom && feeds[selectedRoom.id];
  const isLoading = selectedRoom !== undefined && loadingId === selectedRoom.id;

  /**
   * Relit les salons, et les sondages et débats du salon affiché. Une seule relecture pour toutes les actions
   * d'administrateur, ici ou ailleurs : chacun voit ce que ses droits lui permettent de lire, sans doublon.
   */
  async function refresh() {
    const run = ++refreshRunRef.current;
    try {
      const freshRooms = await fetchActiveRoomsClient();
      const room = freshRooms.find((r) => r.slug === selectedSlug) ?? freshRooms[0];
      const activity = room && (await fetchRoomActivityClient(room.id));
      if (run !== refreshRunRef.current) return;

      setRooms(freshRooms);
      // Les noms des salons figurent aussi dans l'en-tête, rendu par le serveur.
      if (namesOf(freshRooms) !== namesOf(rooms)) router.refresh();
      if (!room) return;
      setFeeds((prev) => (prev[room.id] ? { ...prev, [room.id]: { ...prev[room.id], ...activity } } : prev));
      if (room.slug !== selectedSlug) {
        // Le salon affiché a disparu.
        setSelectedSlug(room.slug);
        loadRoom(room, true);
      }
    } catch {
      // Lecture impossible : l'affichage reste en place jusqu'à la prochaine relecture.
    }
  }

  const requestRefresh = useCoalesced(() => void refresh());

  // `rooms` porte aussi le signal des sondages et des débats (déclencheur `touch_room`).
  useLiveChannel("fan-zone-rooms", ROOM_TABLES, requestRefresh, requestRefresh);

  // Le salon est chargé au moment où on le choisit, pas dans un effet qui suivrait `selectedSlug`.
  function openRoom(room: RoomView) {
    setSelectedSlug(room.slug);
    // Déjà lu : affiché tout de suite, puis relu.
    if (loadedIdsRef.current.has(room.id)) requestRefresh();
    else loadRoom(room, true);
  }

  function handleRoomCreated(room: RoomView) {
    // Une relecture partie avant la création ne connaît pas ce salon : son résultat est écarté.
    refreshRunRef.current += 1;
    setRooms((prev) => (prev.some((r) => r.id === room.id) ? prev : [...prev, room]));
    setFeeds((prev) => ({ ...prev, [room.id]: emptyFeed() }));
    loadedIdsRef.current.add(room.id);
    openRoom(room);
  }

  if (!selectedRoom) {
    return (
      <p className="editorial border-y border-ink py-10 text-2xl text-ink/60">
        Aucun salon ouvert pour le moment.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <GuestBanner />

      <AdminToolbar
        currentRoom={selectedRoom}
        onRoomCreated={handleRoomCreated}
        onChanged={requestRefresh}
      />

      <CompetitionTabs
        competitions={tabs}
        selected={selectedRoom.slug}
        onSelect={(slug) => withRoom(slug, openRoom)}
        onPrefetch={(slug) => withRoom(slug, (room) => loadRoom(room, false))}
        ariaLabel="Salons"
      />

      <div
        role="tabpanel"
        id={`panel-${selectedRoom.slug}`}
        aria-labelledby={`tab-${selectedRoom.slug}`}
        tabIndex={0}
        className="grid grid-cols-1 gap-10 outline-none lg:grid-cols-12 lg:gap-0"
      >
        <div className="lg:col-span-7 lg:border-r lg:border-ink lg:pr-8">
          {isLoading || !feed ? (
            <CardSkeleton rows={5} />
          ) : (
            <MessageFeed
              key={selectedRoom.id}
              roomId={selectedRoom.id}
              initialMessages={feed.messages.messages}
              initialCursor={feed.messages.nextCursor}
            />
          )}
        </div>

        <aside className="lg:col-span-5 lg:pl-8">
          {feed && (
            <>
              <PollList
                key={`polls-${selectedRoom.id}`}
                polls={feed.polls}
                onChanged={requestRefresh}
              />
              <DebateList
                key={`debates-${selectedRoom.id}`}
                debates={feed.debates}
                onChanged={requestRefresh}
              />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
