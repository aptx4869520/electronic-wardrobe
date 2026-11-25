"use client";

import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useReportBusy } from "@/components/page-loading/busy";
import styles from "@/features/wishlist/components/wishlist.module.css";
import { useMessages } from "@/i18n/client";

const SOURCES = [
  { key: "mine", href: "/closet" },
  { key: "wishlist", href: "/closet?view=wishlist" },
  // Plus and Pro only (owner, 2026-11-26).
  { key: "archive", href: "/closet?view=archive" },
] as const;

type Source = (typeof SOURCES)[number]["key"];

// A spring that overshoots a touch, like the friend's views (owner, 2026-10-24).
const FLOW = { type: "spring", stiffness: 420, damping: 24, mass: 0.8 } as const;

// A member's closet has two sides (ADR 0045): their own pieces, and friends' pieces they saved. The
// pill slides at the press (owner, 2026-10-27) rather than when the other side has arrived from the
// server; meanwhile the side being left dims (data-pending, wishlist.module.css) and the top bar runs.
export function ClosetSourceSwitch({ current, archive = false }: {
  readonly current: Source;
  // Whether the Archive side is offered (Plus and Pro).
  readonly archive?: boolean;
}) {
  const router = useRouter();
  const t = useMessages().common.closetSources;
  const [pending, startTransition] = useTransition();
  // The side pressed while the page still shows `from`; forgotten once the page has moved on.
  const [chosen, setChosen] = useState<{ readonly from: Source; readonly to: Source } | null>(null);
  const shown = chosen && chosen.from === current ? chosen.to : current;
  useReportBusy(pending);

  return (
    <nav className={styles.sourceSwitch} aria-label={t.label} data-pending={pending || undefined}>
      {SOURCES.filter((source) => source.key !== "archive" || archive).map((source) => (
        <a
          key={source.key}
          href={source.href}
          aria-current={source.key === current ? "page" : undefined}
          data-shown={source.key === shown || undefined}
          onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (source.key === shown) return;
            setChosen({ from: current, to: source.key });
            startTransition(() => router.push(source.href));
          }}
        >
          {source.key === shown ? <motion.span layoutId="closet-source-pill" className={styles.sourcePill} transition={FLOW} aria-hidden="true" /> : null}
          <span className={styles.sourceLabel}>{t[source.key]}</span>
        </a>
      ))}
    </nav>
  );
}
