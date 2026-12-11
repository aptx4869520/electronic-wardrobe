"use client";

import { useState } from "react";
import { InfoTip } from "@/components/info-tip/info-tip";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import { GARMENT_STYLES } from "@/features/garments/constants";
import { saveOutfitPreferences } from "@/features/preferences/actions/preferences";
import { COMMUTES, LAYERINGS, MAX_NOTES, ROTATIONS, SENSITIVITIES, type OutfitPreferences, type StyleTag } from "@/features/preferences/outfit-preferences";
import { useMessages } from "@/i18n/client";
import styles from "@/features/preferences/components/outfit-preferences-form.module.css";

// Settings → Outfit preferences (owner, 2026-11-23): how the member feels the temperature, gets about,
// layers, which styles they like, repeats or rotation, and their own words to the AI. Saved together.
export function OutfitPreferencesForm({ initial }: { readonly initial: OutfitPreferences }) {
  const t = useMessages().outfit;
  const feedback = useActionFeedback();
  const [draft, setDraft] = useState(initial);
  const [notes, setNotes] = useState(initial.notes ?? "");

  const choice = <K extends "sensitivity" | "commute" | "layering" | "rotation">(key: K, values: readonly string[], names: Record<string, string>) => (
    <label className={styles.row}>
      <span>{t[key]}</span>
      <MorphSelect className={styles.select} ariaLabel={t[key]} value={draft[key] ?? ""}
        options={[{ value: "", label: t.notSet }, ...values.map((value) => ({ value, label: names[value] }))]}
        onChange={(value) => setDraft({ ...draft, [key]: value || null })} />
    </label>
  );

  function toggleStyle(style: StyleTag) {
    setDraft({ ...draft, styles: draft.styles.includes(style) ? draft.styles.filter((entry) => entry !== style) : [...draft.styles, style] });
  }

  return (
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      void feedback.run(async () => (await saveOutfitPreferences({ ...draft, notes })).ok);
    }}>
      {choice("sensitivity", SENSITIVITIES, t.sensitivityOptions)}
      {choice("commute", COMMUTES, t.commuteOptions)}
      {choice("layering", LAYERINGS, t.layeringOptions)}
      {choice("rotation", ROTATIONS, t.rotationOptions)}
      <div className={styles.row}>
        <span>{t.styles}</span>
        <div className={styles.chips} role="group" aria-label={t.styles}>
          {GARMENT_STYLES.map((style) => (
            <button key={style} type="button" className={styles.chip} aria-pressed={draft.styles.includes(style)} onClick={() => toggleStyle(style)}>
              {t.styleNames[style]}
            </button>
          ))}
        </div>
      </div>
      <label className={styles.notes}>
        <span><InfoTip title={t.notes}>{t.notesHint}</InfoTip></span>
        <textarea value={notes} maxLength={MAX_NOTES} rows={4} placeholder={t.notesPlaceholder} onChange={(event) => setNotes(event.target.value)} />
        <em>{notes.length}/{MAX_NOTES}</em>
      </label>
      <div className={styles.foot}>
        <button type="submit" className={`${styles.save} ${feedbackHost}`} disabled={feedback.busy}>
          <FeedbackIcon state={feedback.state} round={feedback.round}>{null}</FeedbackIcon>
          <span>{feedback.state === "ok" ? t.saved : t.save}</span>
        </button>
      </div>
    </form>
  );
}
