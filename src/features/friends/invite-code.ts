// Invite codes (ADR 0023): the format app_users.invite_code is checked against.
const CODE = /^[A-Za-z0-9_-]{16,64}$/;

// The invite code in what was pasted: a whole invite link (from any copy of this site) or the code.
export function inviteCodeFrom(text: string): string | null {
  const value = text.trim();
  if (CODE.test(value)) return value;
  try {
    const code = new URL(value).searchParams.get("code");
    return code && CODE.test(code) ? code : null;
  } catch {
    return null;
  }
}
