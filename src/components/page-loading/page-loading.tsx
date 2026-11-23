"use client";

import { useMessages } from "@/i18n/client";
import type { Messages } from "@/i18n/messages/en";
import styles from "@/components/page-loading/page-loading.module.css";

// What a page shows while the server prepares it (owner, 2026-10-24): only if the wait goes past a
// moment, a faint outline of the page, so a quick page never flashes a skeleton (the top bar is
// NavigationProgress's). `layout` picks the outline closest to the page that is coming.
// `page` names the words from the dictionary (a loading.tsx has no request to read the language from, but it
// renders inside LocaleProvider); `label` is for a caller that already has its words.
export function PageLoading({ layout = "grid", page, label }: {
  readonly layout?: "grid" | "panel" | "calendar";
  readonly page?: keyof Messages["common"]["pageLoading"];
  readonly label?: string;
}) {
  const words = useMessages().common.pageLoading;
  return (
    <div className={styles.loading} role="status" aria-live="polite">
      <span className={styles.label}>{label ?? (page ? words[page] : "")}</span>
      <div className={styles.outline} data-layout={layout} aria-hidden="true">
        <span className={styles.title} />
        {layout === "panel" ? (
          <div className={styles.panel}>
            <span className={styles.side} />
            <span className={styles.main} />
          </div>
        ) : (
          <div className={styles.grid}>
            {Array.from({ length: layout === "calendar" ? 14 : 8 }, (_, index) => (
              <span key={index} className={styles.tile} style={{ animationDelay: `${index * 60}ms` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
