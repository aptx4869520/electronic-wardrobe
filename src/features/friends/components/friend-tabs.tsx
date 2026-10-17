import Link from "next/link";
import styles from "@/features/friends/components/friend-tabs.module.css";

export type FriendView = "closet" | "looks" | "suggest";

const TABS: readonly { readonly view: FriendView; readonly label: string }[] = [
  { view: "closet", label: "Closet" },
  { view: "looks", label: "Looks" },
  { view: "suggest", label: "Suggest a look" },
];

// A friend's pages (ADR 0023, 0030): their pieces, their saved looks, and composing one for them.
export function FriendTabs({ userId, name, current }: { readonly userId: string; readonly name: string; readonly current: FriendView }) {
  return (
    <nav className={styles.tabs} aria-label={`${name}'s wardrobe`}>
      <p>{name}</p>
      <div>
        {TABS.map((tab) => (
          <Link
            key={tab.view}
            href={`/friends?user=${encodeURIComponent(userId)}${tab.view === "closet" ? "" : `&view=${tab.view}`}`}
            aria-current={tab.view === current ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
