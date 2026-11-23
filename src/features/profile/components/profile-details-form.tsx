"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { updateProfile } from "@/features/profile/actions/profile";
import { AvatarPicker } from "@/features/profile/components/avatar-picker";
import { useMessages } from "@/i18n/client";
import styles from "@/features/profile/components/profile-shell.module.css";

interface ProfileDetailsFormProps {
  readonly displayName: string;
  readonly username: string | null;
  readonly bio: string | null;
  readonly avatarUrl: string | null;
}

// The name friends see, an optional @username and a short bio (ADR 0031), under the picture, which
// starts as the sign-in account's and can be replaced (it saves on its own, without Save).
export function ProfileDetailsForm({ displayName, username, bio, avatarUrl }: ProfileDetailsFormProps) {
  const t = useMessages().people.profile.details;
  const router = useRouter();
  const [values, setValues] = useState({ displayName, username: username ?? "", bio: bio ?? "" });
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const changed = values.displayName !== displayName || values.username !== (username ?? "") || values.bio !== (bio ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateProfile(values);
      // Saved: back to the overview, which shows the new name (owner, 2026-11-22: the page used to stay
      // on the form). A refusal stays here with its reason.
      if (result.ok) {
        router.push("/profile?saved=1");
        router.refresh();
        return;
      }
      setMessage(result.message);
    });
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <AvatarPicker avatarUrl={avatarUrl} initial={displayName.slice(0, 1).toUpperCase()} />

      <label className={styles.field}>
        <span>{t.name}</span>
        <input
          value={values.displayName}
          maxLength={60}
          required
          autoComplete="nickname"
          onChange={(event) => setValues({ ...values, displayName: event.target.value })}
        />
        <small>{t.nameHint}</small>
      </label>

      <label className={styles.field}>
        <span>{t.username}</span>
        <div className={styles.prefixed}>
          <span aria-hidden="true">@</span>
          <input
            value={values.username}
            maxLength={30}
            autoComplete="username"
            placeholder={t.usernamePlaceholder}
            onChange={(event) => setValues({ ...values, username: event.target.value.toLowerCase() })}
          />
        </div>
        <small>{t.usernameHint}</small>
      </label>

      <label className={styles.field}>
        <span>{t.bio}</span>
        <textarea
          value={values.bio}
          maxLength={160}
          rows={3}
          placeholder={t.bioPlaceholder}
          onChange={(event) => setValues({ ...values, bio: event.target.value })}
        />
        <small>{values.bio.length} / 160</small>
      </label>

      <div className={styles.formActions}>
        <button type="submit" className={styles.primary} disabled={pending || !changed || !values.displayName.trim()}>
          {pending ? t.saving : t.save}
        </button>
        {/* Leaving without saving sits beside Save, rather than an arrow on its own line below. */}
        <Link href="/profile" className={styles.secondary}>{t.cancel}</Link>
        <p role="status" aria-live="polite">{message}</p>
      </div>
    </form>
  );
}
