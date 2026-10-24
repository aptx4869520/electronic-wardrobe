"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { updateAvatar } from "@/features/profile/actions/profile";
import styles from "@/features/profile/components/avatar-picker.module.css";

const SEND_EDGE = 1024;
const MAX_SEND_BYTES = 900_000;

// A photo straight from a phone is several megabytes; this sends a 1024 px JPEG instead (the server
// still makes the final square). A file the browser cannot draw is sent as it is when it is small.
async function shrink(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, SEND_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  } catch {
    return file.size <= MAX_SEND_BYTES ? file : null;
  }
}

interface AvatarPickerProps {
  readonly avatarUrl: string | null;
  readonly initial: string;
  // Smaller, for a settings row.
  readonly compact?: boolean;
}

// The member's picture; hovering it (or focusing it) dims it and shows a +, and choosing a file
// replaces it right away (2026-10-23). On touch screens the + always shows in a corner.
export function AvatarPicker({ avatarUrl, initial, compact }: AvatarPickerProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  // The file dialog hands focus back to the button when it closes, which left the + showing
  // (owner, 2026-10-24); the button lets go of it whether a file was chosen or not.
  useEffect(() => {
    const field = input.current;
    const release = () => button.current?.blur();
    field?.addEventListener("cancel", release);
    return () => field?.removeEventListener("cancel", release);
  }, []);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    button.current?.blur();
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage("");
    startTransition(async () => {
      const blob = await shrink(file);
      if (!blob) {
        setMessage("That picture is too large. Try a JPEG or PNG.");
        return;
      }
      const form = new FormData();
      form.set("avatar", blob, "avatar");
      const result = await updateAvatar(form);
      if (result.ok) router.refresh();
      else setMessage(result.message);
    });
  }

  return (
    <div className={styles.row} data-compact={compact || undefined}>
      <button
        ref={button}
        type="button"
        className={styles.picker}
        data-pending={pending || undefined}
        disabled={pending}
        aria-label="Change picture"
        onClick={() => input.current?.click()}
      >
        {avatarUrl ? (
          <Image src={avatarUrl} alt="" width={64} height={64} className={styles.picture} unoptimized />
        ) : (
          <span className={styles.picture} aria-hidden="true">{initial}</span>
        )}
        <span className={styles.overlay} aria-hidden="true">
          <svg viewBox="0 0 16 16" width="18" height="18">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={choose} />
      <p role="status" aria-live="polite" className={styles.message}>{pending ? "Uploading…" : message}</p>
    </div>
  );
}
