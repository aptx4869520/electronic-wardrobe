// Friend codes (ADR 0023, short codes 2026-10-24): one per account, eight characters a person can read
// out or type, shown as two groups (K7QM-2XPA). The letters leave out I and O, which pass for 1 and 0,
// and the format is the one app_users.invite_code is checked against.
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const INVITE_CODE_LENGTH = 8;
export const INVITE_CODE_PATTERN = /^[2-9A-HJ-NP-Z]{8}$/;

// A new random code. 32 letters divide 256 evenly, so every letter is equally likely.
export function newInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(INVITE_CODE_LENGTH));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

// As it is shown: two groups of four.
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

// A code as typed: any case, with or without the dash or spaces. Null when it cannot be one.
export function normalizeInviteCode(text: string): string | null {
  const code = text.replace(/[\s-]/g, "").toUpperCase();
  return INVITE_CODE_PATTERN.test(code) ? code : null;
}

// The code in what was pasted: a whole invite link (from any copy of this site) or the code itself.
export function inviteCodeFrom(text: string): string | null {
  const value = text.trim();
  const bare = normalizeInviteCode(value);
  if (bare) return bare;
  try {
    const code = new URL(value).searchParams.get("code");
    return code ? normalizeInviteCode(code) : null;
  } catch {
    return null;
  }
}
