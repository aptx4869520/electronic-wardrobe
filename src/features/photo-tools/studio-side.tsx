import { InfoTip } from "@/components/info-tip/info-tip";
import type { ReactNode } from "react";
import styles from "./studio-bench.module.css";

// The right column of every Studio tool (owner chose layout A, 2026-12-10): what it does on top, its
// settings in the middle, the button always at the bottom, so it never moves between tools.
export function StudioSide({ title, about, children, foot }: { readonly title: string; readonly about: string; readonly children?: ReactNode; readonly foot: ReactNode }) {
  return <section className={styles.side} aria-label={title} onClick={(event) => event.stopPropagation()}>
    <header className={styles.sideHead}><h2><InfoTip title={title}>{about}</InfoTip></h2></header>
    <div className={styles.sideFields}>{children}</div>
    <footer className={styles.sideFoot}>{foot}</footer>
  </section>;
}

export function RunButton({ label, price, disabled, onClick }: { readonly label: string; readonly price?: string; readonly disabled?: boolean; readonly onClick: (button: HTMLButtonElement) => void }) {
  return <button type="button" className={styles.run} disabled={disabled} onClick={(event) => onClick(event.currentTarget)}>{label}{price ? <small>{price}</small> : null}</button>;
}

// A picture frame with nothing in it yet.
export function BlankPictureIcon() {
  return <svg className={styles.blankIcon} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="6" y="9" width="36" height="30" rx="4" /><circle cx="17" cy="19" r="3.2" /><path d="m7 34 10-9 7 6 7-8 10 10" />
  </svg>;
}
