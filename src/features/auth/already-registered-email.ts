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
  const subject = "You already have an Electronic Wardrobe account";
  const text = [
    "Someone, probably you, just tried to create an Electronic Wardrobe account with this address.",
    "",
    `You already have one. Sign in with ${ways}:`,
    options.signInUrl,
    "",
    "If this was not you, you can ignore this email. Nothing has changed on your account.",
  ].join("\n");
  const html = [
    "<p>Someone, probably you, just tried to create an Electronic Wardrobe account with this address.</p>",
    `<p>You already have one. Sign in with ${escapeHtml(ways)}:<br><a href="${escapeHtml(options.signInUrl)}">${escapeHtml(options.signInUrl)}</a></p>`,
    "<p>If this was not you, you can ignore this email. Nothing has changed on your account.</p>",
  ].join("\n");
  return { subject, text, html };
}
