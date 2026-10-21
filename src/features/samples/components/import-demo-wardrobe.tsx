"use client";

import { useState } from "react";
import { importDemoWardrobe } from "@/features/samples/actions/import-demo";
import styles from "@/features/profile/components/profile-shell.module.css";

// Profile → Account, where the demo import is switched on (ADR 0044 addendum).
export function ImportDemoWardrobe() {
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
      ? "You already have every demo piece."
      : `Added ${result.pieces} piece${result.pieces === 1 ? "" : "s"} and ${result.looks} look${result.looks === 1 ? "" : "s"}, labelled Sample.`);
  }

  return (
    <div className={styles.demoImport}>
      <h2>Demo wardrobe</h2>
      <p className={styles.muted}>
        For testing: copies the 10 demo pieces and 3 demo looks into your closet, hidden from friends.
        Pieces you already have as samples are skipped. Model pictures are made when you dress a look.
      </p>
      <button type="button" onClick={run} disabled={busy}>{busy ? "Adding…" : "Add all demo pieces"}</button>
      {message ? <p className={styles.muted} role="status">{message}</p> : null}
    </div>
  );
}
