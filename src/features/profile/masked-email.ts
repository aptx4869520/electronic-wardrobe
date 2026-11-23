// Settings → Account shows the sign-in address half hidden until the eye is pressed (owner,
// 2026-11-22), so it is not on screen for whoever looks over a shoulder or at a screenshot. The first
// two characters and the domain stay; the rest is a fixed run of dots, so its length is not given away.
export function maskEmail(address: string): string {
  const at = address.lastIndexOf("@");
  if (at <= 0) return "••••";
  const local = address.slice(0, at);
  const kept = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${kept}••••${address.slice(at)}`;
}

const METHOD_NAMES: Readonly<Record<string, string>> = { email: "Email", google: "Google", github: "GitHub" };

const ORDER = ["email", "google", "github"] as const;
export type LinkedMethodKey = (typeof ORDER)[number];

// The known ways into the account, in a steady order (email, Google, GitHub).
export function linkedMethodKeys(methods: readonly string[]): LinkedMethodKey[] {
  return ORDER.filter((method) => methods.includes(method));
}

// The same as words: "Email · Google · GitHub".
// `emailName` is the page's word for email ("電子郵件" on the Chinese site); Google and GitHub are names.
export function describeLinkedMethods(methods: readonly string[], emailName: string = METHOD_NAMES.email): string | null {
  const known = linkedMethodKeys(methods);
  return known.length > 0 ? known.map((method) => (method === "email" ? emailName : METHOD_NAMES[method])).join(" · ") : null;
}
