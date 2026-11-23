import { GitHubMark, GoogleMark, MailMark } from "@/features/auth/components/provider-marks";
import { describeLinkedMethods, linkedMethodKeys } from "@/features/profile/masked-email";
import styles from "@/features/profile/components/linked-methods.module.css";

const MARKS = { email: MailMark, google: GoogleMark, github: GitHubMark } as const;

// Settings → Account: every way into the account as its mark (owner, 2026-11-22), named for screen
// readers and on hover.
export function LinkedMethods({ methods, emailName }: { readonly methods: readonly string[]; readonly emailName?: string }) {
  const keys = linkedMethodKeys(methods);
  if (keys.length === 0) return null;
  return (
    <span className={styles.marks} role="img" aria-label={describeLinkedMethods(methods, emailName) ?? undefined}>
      {keys.map((key) => {
        const Mark = MARKS[key];
        return (
          <span key={key} className={styles.mark} title={describeLinkedMethods([key], emailName) ?? undefined}>
            <Mark size={18} />
          </span>
        );
      })}
    </span>
  );
}
