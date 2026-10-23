"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { updateProfile } from "@/features/profile/actions/profile";
import { AvatarPicker } from "@/features/profile/components/avatar-picker";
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
  const router = useRouter();
  const [values, setValues] = useState({ displayName, username: username ?? "", bio: bio ?? "" });
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const changed = values.displayName !== displayName || values.username !== (username ?? "") || values.bio !== (bio ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateProfile(values);
      setMessage(result.ok ? "Saved." : result.message);
      if (result.ok) router.refresh();
    });
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <AvatarPicker avatarUrl={avatarUrl} initial={displayName.slice(0, 1).toUpperCase()} />

      <label className={styles.field}>
        <span>Name</span>
        <input
          value={values.displayName}
          maxLength={60}
          required
          autoComplete="nickname"
          onChange={(event) => setValues({ ...values, displayName: event.target.value })}
        />
        <small>What friends see on invites, suggestions and your wardrobe.</small>
      </label>

      <label className={styles.field}>
        <span>Username</span>
        <div className={styles.prefixed}>
          <span aria-hidden="true">@</span>
          <input
            value={values.username}
            maxLength={30}
            autoComplete="username"
            placeholder="optional"
            onChange={(event) => setValues({ ...values, username: event.target.value.toLowerCase() })}
          />
        </div>
        <small>3–30 lowercase letters, numbers, _ or .</small>
      </label>

      <label className={styles.field}>
        <span>Bio</span>
        <textarea
          value={values.bio}
          maxLength={160}
          rows={3}
          placeholder="A line about your style"
          onChange={(event) => setValues({ ...values, bio: event.target.value })}
        />
        <small>{values.bio.length} / 160</small>
      </label>

      <div className={styles.formActions}>
        <button type="submit" className={styles.primary} disabled={pending || !changed || !values.displayName.trim()}>
          {pending ? "Saving…" : "Save"}
        </button>
        <p role="status" aria-live="polite">{message}</p>
      </div>
    </form>
  );
}
