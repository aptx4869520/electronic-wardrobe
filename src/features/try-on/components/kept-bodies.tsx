"use client";

import { useEffect, useState, useTransition } from "react";
import { forgetKeptBody, keepBody, listKeptBodies, type KeptBodiesResult } from "@/features/try-on/actions/member-body";
import type { BodySpec } from "@/features/try-on/body/body-model";
import type { KeptBody } from "@/features/try-on/repositories/postgres-kept-bodies-repository";
import { useMessages } from "@/i18n/client";
import styles from "@/features/try-on/components/kept-bodies.module.css";

// "My bodies" on Model (ADR 0103): sizes kept by name, Pro five and others one. A chip loads its
// sizes into the panel; Apply then dresses them, as with any change. Hidden for a visitor.
export function KeptBodies({ draft, onLoad }: { readonly draft: BodySpec; readonly onLoad: (body: BodySpec) => void }) {
  const t = useMessages().compose.bodyPanel.kept;
  const [state, setState] = useState<{ readonly bodies: readonly KeptBody[]; readonly max: number | null } | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void listKeptBodies().then((result) => { if (live && result.ok) setState(result); });
    return () => { live = false; };
  }, []);

  if (!state) return null;
  const take = (result: KeptBodiesResult) => {
    if (result.ok) { setState(result); setMessage(null); return true; }
    setMessage(result.message ?? t.failed);
    return false;
  };

  return (
    <div className={styles.kept}>
      <div className={styles.head}>
        <span className={styles.title}>{t.title}</span>
        {state.max !== null ? <span className={styles.count}>{t.count(state.bodies.length, state.max)}</span> : null}
      </div>
      {state.bodies.length ? (
        <ul className={styles.chips}>
          {state.bodies.map((kept) => (
            <li key={kept.id}>
              <button type="button" className={styles.chip} title={t.use(kept.name)} aria-label={t.use(kept.name)} onClick={() => onLoad(kept.body)}>{kept.name}</button>
              <button type="button" className={styles.remove} aria-label={t.remove(kept.name)} disabled={pending}
                onClick={() => start(async () => { take(await forgetKeptBody(kept.id)); })}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
      {naming ? (
        <form className={styles.form} onSubmit={(event) => {
          event.preventDefault();
          start(async () => { if (take(await keepBody({ name, body: draft }))) { setNaming(false); setName(""); } });
        }}>
          <input value={name} maxLength={40} placeholder={t.namePlaceholder} aria-label={t.name} autoFocus onChange={(event) => setName(event.target.value)} />
          <button type="submit" className={styles.save} disabled={pending || !name.trim()}>{t.confirm}</button>
          <button type="button" className={styles.text} onClick={() => { setNaming(false); setMessage(null); }}>{t.cancel}</button>
        </form>
      ) : (
        <button type="button" className={styles.text} onClick={() => setNaming(true)}>{t.save}</button>
      )}
      {message ? <p className={styles.message} role="status">{message}</p> : null}
    </div>
  );
}
