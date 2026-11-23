import type { WardrobeUnavailableReason } from "@/features/wardrobe/current-wardrobe";
import styles from "@/features/wardrobe/components/wardrobe-unavailable.module.css";
import { getMessages } from "@/i18n/server";

export async function WardrobeUnavailable({ reason }: { readonly reason: WardrobeUnavailableReason }) {
  const t = (await getMessages()).account.wardrobeUnavailable;
  return (
    <div className={styles.notice} role="alert">
      <p className={styles.eyebrow}>{t.eyebrow}</p>
      <p>{t[reason]}</p>
    </div>
  );
}
