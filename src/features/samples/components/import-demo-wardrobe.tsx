"use client";

import { useState } from "react";
import { importDemoWardrobe } from "@/features/samples/actions/import-demo";
import { useMessages } from "@/i18n/client";
import styles from "@/features/profile/components/profile-shell.module.css";

// Profile → Account, where the demo import is switched on (ADR 0044 addendum).
export function ImportDemoWardrobe() {
  const t = useMessages().closet.demoImport;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run() {
    setBusy(true);
    setMessage("");
    const result = await importDemoWardrobe();
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setMessage(result.pieces === 0
      ? t.haveAll
      : t.added(result.pieces, result.looks));
  }

  return (
    <div className={styles.demoImport}>
      <h2>{t.title}</h2>
      <p className={styles.muted}>{t.hint}</p>
      <button type="button" onClick={run} disabled={busy}>{busy ? t.adding : t.add}</button>
      {message ? <p className={styles.muted} role="status">{message}</p> : null}
    </div>
  );
}
