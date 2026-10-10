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
import type { AuthViewer } from "@/features/auth/types";

type AuthSessionState =
  | { readonly status: "loading"; readonly viewer: null }
  | { readonly status: "authenticated"; readonly viewer: AuthViewer }
  | { readonly status: "unauthenticated" | "unavailable"; readonly viewer: null };

type AuthSessionContextValue = AuthSessionState & {
  readonly refresh: () => Promise<AuthSessionState>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

async function loadAuthSession(): Promise<AuthSessionState> {
  try {
    const response = await fetch("/api/auth/session", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.ok) {
      const body = await response.json() as { viewer: AuthViewer | null };
      return body.viewer
        ? { status: "authenticated", viewer: body.viewer }
        : { status: "unauthenticated", viewer: null };
    }

    return { status: "unavailable", viewer: null };
  } catch {
    return { status: "unavailable", viewer: null };
  }
}

export function AuthSessionProvider({ children }: { readonly children: ReactNode }) {
  const [session, setSession] = useState<AuthSessionState>({ status: "loading", viewer: null });

  const refresh = useCallback(async (): Promise<AuthSessionState> => {
    const nextState = await loadAuthSession();
    setSession(nextState);
    return nextState;
  }, []);

  useEffect(() => {
    let active = true;
    void loadAuthSession().then((nextState) => {
      if (active) setSession(nextState);
    });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(() => ({ ...session, refresh }), [refresh, session]);
  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession() {
  const context = useContext(AuthSessionContext);
  if (!context) throw new Error("useAuthSession must be used within AuthSessionProvider");
  return context;
}
