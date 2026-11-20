import Image from "next/image";
import styles from "@/features/friends/components/friend-face.module.css";

// Who a friend notification is from (ADR 0093): the head and shoulders of their pixel character
// (ADR 0092), else their picture, else the first letter of their name. Decorative: the name is
// always written beside it.
export interface FriendFaceProps {
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly characterUrl: string | null;
  // "large": 56px (lists and the pop-up); "small": 24px (header menu).
  readonly size: "large" | "small";
}

// Only our own character address is put into a CSS url() (it comes from app_users.character_url).
const CHARACTER_PATH = /^\/api\/character\/[A-Za-z0-9-]+(\?v=[A-Za-z0-9_-]+)?$/;

export function FriendFace({ name, avatarUrl, characterUrl, size }: FriendFaceProps) {
  if (characterUrl && CHARACTER_PATH.test(characterUrl)) {
    return (
      <span
        className={styles.face}
        data-size={size}
        data-kind="character"
        style={{ backgroundImage: `url("${characterUrl}")` }}
        aria-hidden="true"
      />
    );
  }
  if (avatarUrl) {
    const pixels = size === "large" ? 56 : 24;
    return (
      <Image src={avatarUrl} alt="" width={pixels} height={pixels} className={styles.face} data-size={size} unoptimized />
    );
  }
  return (
    <span className={styles.face} data-size={size} data-kind="letter" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
