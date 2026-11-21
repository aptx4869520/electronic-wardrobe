// The mail sent when someone tries to make an account for an address that already has one (ADR 0094,
// option B): the sign-up page always says "check your email", and only the address's owner learns,
// here, that the account exists and how to sign in.
const METHOD_NAMES: Record<string, string> = {
  google: "Google",
  github: "GitHub",
  email: "your email and password, or an email link",
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function alreadyRegisteredEmail(
  providers: readonly string[],
  options: { readonly signInUrl: string },
): { readonly subject: string; readonly text: string; readonly html: string } {
  const names = [...new Set(providers)].map((provider) => METHOD_NAMES[provider]).filter(Boolean) as string[];
  const ways = names.length > 0 ? names.join(", or ") : "the way you signed up";
  const subject = "You already have an Ordrobe account";
  const text = [
    "Someone, probably you, just tried to create an Ordrobe account with this address.",
    "",
    `You already have one. Sign in with ${ways}:`,
    options.signInUrl,
    "",
    "If this was not you, you can ignore this email. Nothing has changed on your account.",
  ].join("\n");
  const url = escapeHtml(options.signInUrl);
  // The same look as Supabase's account emails (supabase/templates/) and the payment receipt (2026-11-22).
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f2f0eb">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">You already have an account. Here is how to sign in.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f0eb;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif">
    <tr><td style="padding:40px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto">
        <tr><td style="padding:0 4px 14px;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#141414">Ordrobe</td></tr>
        <tr><td style="padding:32px 28px;border:1px solid #dedad2;border-radius:20px;background:#faf8f4">
          <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;font-weight:500;color:#141414">You already have an account</h1>
          <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#141414">Someone, probably you, just tried to create an Ordrobe account with this address. You already have one.</p>
          <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#141414">Sign in with ${escapeHtml(ways)}.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px">
            <tr><td style="border-radius:999px;background:#141414">
              <a href="${url}" style="display:inline-block;padding:13px 26px;border-radius:999px;color:#faf8f4;text-decoration:none;font-size:14px;font-weight:500;letter-spacing:.02em">Sign in</a>
            </td></tr>
          </table>
          <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#6b6760">If the button does not work, copy this address into your browser:<br><a href="${url}" style="color:#6b6760;word-break:break-all">${url}</a></p>
          <p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:#6b6760">If this was not you, you can ignore this email. Nothing has changed on your account.</p>
        </td></tr>
        <tr><td style="padding:18px 4px 0;font-size:11px;line-height:1.6;color:#6b6760">
          Ordrobe, a quiet archive for the clothes you own.<br>
          Sent because of an action on <a href="https://ordrobe.com" style="color:#6b6760">ordrobe.com</a>. Questions: <a href="mailto:support@ordrobe.com" style="color:#6b6760">support@ordrobe.com</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}
