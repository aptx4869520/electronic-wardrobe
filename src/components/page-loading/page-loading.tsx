import styles from "@/components/page-loading/page-loading.module.css";

// What a page shows while the server prepares it (owner, 2026-10-24): a thin bar running along the
// top at once, then, only if the wait goes past a moment, a faint outline of the page, so a quick
// page never flashes a skeleton. `layout` picks the outline closest to the page that is coming.
export function PageLoading({ layout = "grid", label }: { readonly layout?: "grid" | "panel" | "calendar"; readonly label: string }) {
  return (
    <div className={styles.loading} role="status" aria-live="polite">
      <span className={styles.bar} aria-hidden="true" />
      <span className={styles.label}>{label}</span>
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
