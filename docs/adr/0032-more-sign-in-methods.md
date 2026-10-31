# ADR 0032: Sign in with Google, GitHub or an email link

Date: 2026-10-18

## Status

Accepted by the owner on 2026-10-18 ("加 Email 連結和 GitHub / apple"); Apple was then dropped the
same day ("取消apple的登入方式").

## Context

Members could sign in with Google only. The server already accepts any Firebase user (it verifies
the Firebase ID token and keys the member by the Firebase uid), so more methods only change the
login page and the Firebase project's settings.

## Decisions

1. The login page offers Google and GitHub (Firebase popup sign-in, each button with the provider's
   mark) and an email link
   (passwordless): the address is kept in this browser's localStorage so opening the link here signs
   in at once; opened elsewhere, the page asks for the address again.
2. One wardrobe per person: when a method is refused because the email already signs in another way
   (`auth/account-exists-with-different-credential`), the page keeps the refused credential and links
   it to the account the next time the member signs in on that page with their existing method.
3. A member who signs in by email has no name from the provider; they appear as "Wardrobe owner"
   until they set a name on their profile (ADR 0031).

## Consequences

- Each method must be switched on in the Firebase console (`ew-01-8fa9a`) before it works; until
  then the page reports that the method is not switched on.
- Apple was left out: it needs a paid Apple Developer Program membership (US$99 a year).
- Linking happens only within one visit to the login page; a member who leaves before signing in
  with their existing method is asked again next time.

## Addendum (2026-10-31): a password account confirms its address first

Owner's choice: an account made with an email and password comes in only after the member opens the
link in the verification email (the other choices were letting it in with try-on and friends locked,
or only a reminder). Until then anyone could make a wardrobe under an address that is not theirs.

- `awaitsEmailVerification` (`src/features/auth/email-verification.ts`): a `password` sign-in whose
  token has no `email_verified`. `POST /api/auth/session` refuses it (`AUTH_EMAIL_UNVERIFIED`, 403)
  before the sign-up limit and the account. Sessions made before this rule are left as they are
  (owner, later the same day: "舊的登入狀態不要被踢出、只檢查新的登入"); they end when they expire.
- Google and email links prove the address themselves. GitHub is not held back although Firebase often
  marks its address unverified: GitHub's sign-in is its own proof of the person.
- The login page keeps the Firebase user after making the account and shows "Confirm your email" with
  "I've confirmed it" (reload, refreshed token, session), "Send the link again" and "Use another email".
  The email's link returns to `/login`; confirming more than 5 minutes after signing in asks for the
  password once more (the session still needs a recent sign-in).
