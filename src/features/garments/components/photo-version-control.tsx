"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readPhotoTools, switchPhotoVersion } from "@/features/media/actions/photo-version";
import type { PhotoVersion } from "@/features/media/services/garment-image-upload";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/garments/components/closet.module.css";

type Role = "front" | "back";

export interface KeptPhoto {
  readonly role: Role;
  readonly url: string;
  // When it was kept, so the latest of a touch-up and a switch shows.
  readonly at: number;
}

const LABEL: Record<PhotoVersion, string> = { photo: "Use photo cutout", packshot: "Use packshot" };
const TIP: Record<PhotoVersion, string> = {
  photo: "The packshot is redrawn by AI into a clean catalog image, which can change a piece's shape or details. "
    + "Switch to the cutout of your own photo, exactly as photographed. You can switch back at any time.",
  packshot: "The cutout of your own photo is in use, because the packshot changed the piece's outline or you chose it. "
    + "Switch to the cleaner AI packshot; check that the shape is still right. You can switch back at any time.",
};
const DONE: Record<PhotoVersion, string> = { photo: "Photo cutout in use.", packshot: "Packshot in use." };

// The two versions of a photo (ADR 0074): which one this side could switch to, and the switch.
// `refreshKey` changes when the photo was replaced another way (a touch-up), which drops the other version.
export function usePhotoVersion(garmentId: string, role: Role, enabled: boolean, refreshKey: unknown) {
  const router = useRouter();
  const [versions, setVersions] = useState<Partial<Record<Role, PhotoVersion>>>({});
  // Sides whose touch-up redraws the packshot with a shape note (ADR 0075).
  const [redo, setRedo] = useState<Partial<Record<Role, boolean>>>({});
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | undefined>();
  const [kept, setKept] = useState<KeptPhoto | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    let current = true;
    if (!enabled) return () => { current = false; live.current = false; };
    void readPhotoTools(garmentId).then((found) => {
      if (!current) return;
      setVersions(found.switchTo);
      setRedo(found.redo);
    });
    return () => { current = false; live.current = false; };
  }, [enabled, garmentId, refreshKey]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), 2600);
    return () => clearTimeout(timer);
  }, [message]);

  async function switchVersion() {
    const target = versions[role];
    if (!target || working) return;
    setWorking(true);
    const result = await switchPhotoVersion({ garmentId, role });
    if (!live.current) return;
    setWorking(false);
    if (!result.ok) {
      setMessage(result.reason === "limit-reached"
        ? "You have reached today's photo limit. Try again tomorrow."
        : "The photo could not be switched. It is unchanged.");
      return;
    }
    setVersions((previous) => ({ ...previous, [role]: result.version === "photo" ? "packshot" : "photo" }));
    if (result.imageUrl) setKept({ role, url: result.imageUrl, at: Date.now() });
    setMessage(DONE[result.version]);
    router.refresh();
  }

  return { available: versions[role], redo: redo[role] ?? false, working, message, kept, switchVersion };
}

type PhotoVersionState = ReturnType<typeof usePhotoVersion>;

// Under Touch up: switches between the packshot and the photo's own cutout, its note on hover.
export function PhotoVersionButton({ version }: { readonly version: PhotoVersionState }) {
  if (!version.available) return null;
  return (
    <button
      type="button"
      className={`${styles.touchUpButton} ${reveal.reveal}`}
      onClick={version.switchVersion}
      disabled={version.working}
      aria-describedby="photo-version-tip"
    >
      {/* Scissors: a version cut from a photo. */}
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
        <circle cx="4.2" cy="4.6" r="2" />
        <circle cx="4.2" cy="11.4" r="2" />
        <path d="M5.9 5.7 13.5 12.2M5.9 10.3 13.5 3.8" />
      </svg>
      <span className={`${reveal.label} ${reveal.labelAfter}`}>{version.working ? "Switching…" : LABEL[version.available]}</span>
      <span className={styles.touchUpTip} id="photo-version-tip" role="tooltip">{TIP[version.available]}</span>
    </button>
  );
}

export function PhotoVersionMessage({ version }: { readonly version: PhotoVersionState }) {
  return version.message ? <p className={styles.touchUpMessage} role="status">{version.message}</p> : null;
}
