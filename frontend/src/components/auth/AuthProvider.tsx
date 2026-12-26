"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { signOutAction } from "@/src/app/actions/auth";
import { syncSessionHint } from "@/src/lib/auth/session-hint";
import { createClient } from "@/src/lib/supabase/client";
import { AuthModal } from "@/src/components/auth/AuthModal";
import { useStadiumEntrance } from "@/src/components/entrance/StadiumEntrance";
import type { ProfileView } from "@/src/lib/fan-zone/types";

type AuthIntent = "login" | "signup";

interface AuthContextValue {
  user: User | null;
  profile: ProfileView | null;
  /** Visiteur sans session : lecture seule. */
  isGuest: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  openAuthModal: (intent?: AuthIntent) => void;
  enterGuestMode: () => void;
  requireAuth: <T>(action: () => T | Promise<T>) => Promise<T | undefined>;
  requireAdmin: <T>(action: () => T | Promise<T>) => Promise<T | undefined>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  /** La session a déjà été lue côté serveur : initialUser fait foi, même s'il est null. */
  resolvedOnServer?: boolean;
  initialUser?: User | null;
  initialProfile?: ProfileView | null;
}

export function AuthProvider({
  children,
  resolvedOnServer = false,
  initialUser = null,
  initialProfile = null,
}: AuthProviderProps) {
  const router = useRouter();
  const { enterStadium } = useStadiumEntrance();
  const supabase = useMemo(() => createClient(), []);
  const seeded = resolvedOnServer || initialUser !== null;

  const [user, setUser] = useState<User | null>(initialUser);
  const [profile, setProfile] = useState<ProfileView | null>(initialProfile);
  const [isLoading, setIsLoading] = useState(!seeded);
  const isGuest = !isLoading && !user;
  const [modalOpen, setModalOpen] = useState(false);
  const [modalIntent, setModalIntent] = useState<AuthIntent>("login");

  const fetchProfile = useCallback(
    async (authUser: User) => {
      const { data } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url, role")
        .eq("id", authUser.id)
        .single();

      setProfile(
        data ?? {
          id: authUser.id,
          display_name:
            (authUser.user_metadata?.display_name as string | undefined) ??
            authUser.email?.split("@")[0] ??
            "Supporter",
          avatar_url: null,
          role: "user",
        },
      );
    },
    [supabase],
  );

  useEffect(() => {
    let cancelled = false;

    const applyUser = async (nextUser: User | null) => {
      if (cancelled) return;
      setUser(nextUser);
      if (nextUser) {
        await fetchProfile(nextUser);
      } else {
        setProfile(null);
      }
      setIsLoading(false);
    };

    if (!seeded) {
      void supabase.auth.getSession().then(({ data: { session } }) => {
        void applyUser(session?.user ?? null);
      });
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "INITIAL_SESSION" && seeded) return;
      await applyUser(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabase, fetchProfile, seeded]);

  useEffect(() => {
    if (!isLoading) syncSessionHint(user !== null);
  }, [isLoading, user]);

  const openAuthModal = useCallback((intent: AuthIntent = "login") => {
    setModalIntent(intent);
    setModalOpen(true);
  }, []);

  const enterGuestMode = useCallback(() => {
    setUser(null);
    setProfile(null);
    setIsLoading(false);
  }, []);

  const requireAuth = useCallback(
    async <T,>(action: () => T | Promise<T>): Promise<T | undefined> => {
      if (isLoading) return undefined;
      if (!user) {
        openAuthModal("login");
        return undefined;
      }
      return await action();
    },
    [isLoading, user, openAuthModal],
  );

  const requireAdmin = useCallback(
    async <T,>(action: () => T | Promise<T>): Promise<T | undefined> => {
      if (isLoading) return undefined;
      if (!user) {
        openAuthModal("login");
        return undefined;
      }
      if (profile?.role !== "admin") return undefined;
      return await action();
    },
    [isLoading, user, profile?.role, openAuthModal],
  );

  const handleAuthSuccess = useCallback(async () => {
    setModalOpen(false);
    router.refresh();

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const authUser = session?.user ?? null;
    if (authUser) {
      setUser(authUser);
      await fetchProfile(authUser);
      if (window.location.pathname === "/welcome") enterStadium(() => router.push("/"));
    }
  }, [router, supabase, fetchProfile, enterStadium]);

  const signOut = useCallback(async () => {
    await signOutAction();
    setUser(null);
    setProfile(null);
    router.refresh();
  }, [router]);

  const isAdmin = profile?.role === "admin";

  const value = useMemo(
    () => ({
      user,
      profile,
      isGuest,
      isAdmin,
      isLoading,
      openAuthModal,
      enterGuestMode,
      requireAuth,
      requireAdmin,
      signOut,
    }),
    [
      user,
      profile,
      isGuest,
      isAdmin,
      isLoading,
      openAuthModal,
      enterGuestMode,
      requireAuth,
      requireAdmin,
      signOut,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal
        open={modalOpen}
        intent={modalIntent}
        onClose={() => setModalOpen(false)}
        onSuccess={handleAuthSuccess}
        onSwitchIntent={setModalIntent}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
