"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "@/features/presentation-3d/ar/view-in-ar.module.css";

// Vendored (Apache-2.0, ADR 0042): loading it from npm would pin three.js to 0.183, while the app
// uses 0.186. This build carries its own three.js and loads only when someone opens AR.
const MODEL_VIEWER_SRC = "/vendor/model-viewer/4.4.0/model-viewer.min.js";
let loading: Promise<void> | null = null;

function loadModelViewer(): Promise<void> {
  if (customElements.get("model-viewer")) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = MODEL_VIEWER_SRC;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("The 3D viewer could not load"));
    };
    document.head.append(script);
  }).then(() => customElements.whenDefined("model-viewer").then(() => undefined));
  return loading;
}

// A model at its real size: turn it here, or on a phone place it in the room (Quick Look on
// iPhone, WebXR on Android). Scene Viewer is left out: it fetches the model from a public URL,
// and this one is made in the browser. `load` resolves to the model's URL, or throws a message.
// `turning`: spins slowly on its own; off for a flat standee, which would vanish edge-on.
export default function ArViewer({ title, load, onClose, turning = true }: {
  readonly title: string;
  readonly load: () => Promise<string>;
  readonly onClose: () => void;
  readonly turning?: boolean;
}) {
  // The model is made once, when the viewer opens, whatever the page re-renders meanwhile.
  const [makeModel] = useState(() => load);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [canPlace, setCanPlace] = useState<boolean | null>(null);
  const viewer = useRef<HTMLElement>(null);

  useEffect(() => {
    let current = true;
    let blobUrl: string | null = null;
    Promise.all([loadModelViewer(), makeModel()])
      .then(([, url]) => {
        if (url.startsWith("blob:")) blobUrl = url;
        if (current) setSrc(url);
        else if (blobUrl) URL.revokeObjectURL(blobUrl);
      })
      .catch((error: unknown) => {
        if (current) setFailed(error instanceof Error && error.message ? error.message : "This could not be shown in 3D.");
      });
    return () => {
      current = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [makeModel]);

  // Whether this device can place it in a room is known once the model has loaded.
  useEffect(() => {
    const element = viewer.current;
    if (!element || !src) return;
    const onLoad = () => setCanPlace(Boolean((element as HTMLElement & { canActivateAR?: boolean }).canActivateAR));
    element.addEventListener("load", onLoad);
    return () => element.removeEventListener("load", onLoad);
  }, [src]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Placed at the top of the open dialog (the record is a modal <dialog>, in the browser's top layer,
  // which nothing outside it can cover), or of the page.
  const host = document.querySelector("dialog[open]") ?? document.body;
  return createPortal(
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={`${title} in 3D`}>
      <div className={styles.bar}>
        <p>{title}</p>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {src ? (
        <model-viewer
          ref={viewer}
          className={styles.viewer}
          src={src}
          alt={`${title}, at its real size`}
          ar=""
          ar-modes="webxr quick-look"
          ar-scale="fixed"
          camera-controls=""
          auto-rotate={turning ? "" : undefined}
          shadow-intensity="0.8"
          exposure="1.05"
        >
          <button slot="ar-button" type="button" className={styles.place}>View in your space</button>
        </model-viewer>
      ) : (
        <p className={styles.status}>{failed ?? "Preparing the model…"}</p>
      )}
      {canPlace === false ? (
        <p className={styles.note}>Drag to turn it. Open this page on a phone to place it in your room at life size.</p>
      ) : null}
    </div>,
    host,
  );
}
