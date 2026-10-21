"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import styles from "@/features/presentation-3d/ar/view-in-ar.module.css";

// The viewer, its three.js exporter and <model-viewer> load only when it is opened.
const ArViewer = dynamic(() => import("@/features/presentation-3d/ar/ar-viewer"), { ssr: false });

// "View in AR" (ADR 0042): `load` makes the model when it is opened.
export function ViewInAr({ title, load, className, turning = true }: {
  readonly title: string;
  readonly load: () => Promise<string>;
  readonly className?: string;
  readonly turning?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? styles.open} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
          <path d="M8 1.5l5.5 3.2v6.6L8 14.5l-5.5-3.2V4.7zM8 8l5.5-3.3M8 8L2.5 4.7M8 8v6.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
        View in AR
      </button>
      {open ? <ArViewer title={title} load={load} onClose={() => setOpen(false)} turning={turning} /> : null}
    </>
  );
}
