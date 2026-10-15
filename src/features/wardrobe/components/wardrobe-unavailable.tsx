import type { WardrobeUnavailableReason } from "@/features/wardrobe/current-wardrobe";
import styles from "@/features/wardrobe/components/wardrobe-unavailable.module.css";

const MESSAGES: Record<WardrobeUnavailableReason, string> = {
  "database-not-configured": "Your wardrobe is not connected yet. The site's data store is not configured.",
  "data-integrity-error": "Your wardrobe could not be opened safely. Please contact the site owner.",
  unavailable: "Your wardrobe is unavailable right now. Refresh in a moment to try again.",
};

export function WardrobeUnavailable({ reason }: { readonly reason: WardrobeUnavailableReason }) {
  return (
    <div className={styles.notice} role="alert">
      <p className={styles.eyebrow}>Wardrobe unavailable</p>
      <p>{MESSAGES[reason]}</p>
    </div>
  );
}
