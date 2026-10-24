"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import styles from "@/features/friends/components/friend-tabs.module.css";

export type FriendView = "closet" | "looks" | "suggest";

const VIEWS: readonly FriendView[] = ["closet", "looks", "suggest"];

export function friendHref(userId: string, view: FriendView) {
  return `/friends?user=${encodeURIComponent(userId)}${view === "closet" ? "" : `&view=${view}`}`;
}

function viewIn(search: string): FriendView {
  const asked = new URLSearchParams(search).get("view");
  return VIEWS.includes(asked as FriendView) ? asked as FriendView : "closet";
}

interface Visit {
  readonly userId: string;
  readonly view: FriendView;
  readonly show: (view: FriendView) => void;
  // Where the Closet's Grid/Circle switch goes while visiting (the site header is hidden).
  readonly slot: HTMLElement | null;
  readonly setSlot: (element: HTMLElement | null) => void;
}

const VisitContext = createContext<Visit | null>(null);

export function useVisit() {
  return useContext(VisitContext);
}

// A visit to a friend (owner, 2026-10-24). The friend's wardrobe is read once on the server and the
// three views switch here in the browser: the address moves with history.pushState, which Next keeps in
// step with its router without asking the server again, and Back and Forward land on the right view.
// While mounted it marks <html data-visiting>, which hides the site header; an effect does this rather
// than CSS :has(), because Next keeps a page just left in the document (hidden in an <Activity>), and
// a hidden Activity runs its effects' cleanup, so the mark goes as soon as the visit is left.
export function VisitFrame({ userId, initialView, children }: {
  readonly userId: string;
  readonly initialView: FriendView;
  readonly children: ReactNode;
}) {
  // The view chosen here, while the server still says `from`; a later server render wins.
  const [chosen, setChosen] = useState<{ readonly from: FriendView; readonly to: FriendView } | null>(null);
  const view = chosen && chosen.from === initialView ? chosen.to : initialView;
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const show = useCallback((next: FriendView) => {
    if (next === view) return;
    window.history.pushState(null, "", friendHref(userId, next));
    setChosen({ from: initialView, to: next });
  }, [initialView, userId, view]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.visiting = "";
    const onPop = () => setChosen({ from: initialView, to: viewIn(window.location.search) });
    window.addEventListener("popstate", onPop);
    return () => {
      delete root.dataset.visiting;
      window.removeEventListener("popstate", onPop);
    };
  }, [initialView]);

  return (
    <VisitContext.Provider value={{ userId, view, show, slot, setSlot }}>
      <div className={styles.visit}>{children}</div>
    </VisitContext.Provider>
  );
}

// The place in the bar for the Closet's Grid/Circle switch.
export function VisitViewSlot() {
  const visit = useVisit();
  return <span ref={visit?.setSlot} className={styles.viewSlot} />;
}

// The three views, each made on the server; only the chosen one is shown.
export function VisitViews({ closet, looks, suggest }: {
  readonly closet: ReactNode;
  readonly looks: ReactNode;
  readonly suggest: ReactNode;
}) {
  const view = useVisit()?.view ?? "closet";
  return <div className={styles.fill}>{view === "looks" ? looks : view === "suggest" ? suggest : closet}</div>;
}
