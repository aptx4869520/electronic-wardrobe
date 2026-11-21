// The Content-Security-Policy (ADR 0094). Inline scripts stay allowed: nonces do not fit cacheComponents
// and partial prerendering, so the policy mainly limits where a page may send data (connect, form,
// images) and who may frame it. Images come from this site, Supabase Storage (garment pictures) and the
// pictures Google and GitHub give a member's account.
const TURNSTILE = "https://challenges.cloudflare.com";
const ECPAY = ["https://payment.ecpay.com.tw", "https://payment-stage.ecpay.com.tw"];
const ACCOUNT_PICTURES = ["https://avatars.githubusercontent.com", "https://*.googleusercontent.com"];

export function contentSecurityPolicy(supabaseUrl: string, options: { readonly development?: boolean } = {}): string {
  const supabase = supabaseUrl.replace(/\/+$/, "");
  const realtime = supabase.replace(/^http/, "ws");
  const fromSupabase = supabase ? [supabase] : [];
  const directives: Record<string, readonly string[]> = {
    "default-src": ["'self'"],
    // React's development build evaluates code; the production policy never allows it.
    "script-src": ["'self'", "'unsafe-inline'", ...(options.development ? ["'unsafe-eval'"] : []), TURNSTILE],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...fromSupabase, ...ACCOUNT_PICTURES],
    "font-src": ["'self'", "data:"],
    "media-src": ["'self'", "blob:", ...fromSupabase],
    "connect-src": ["'self'", ...fromSupabase, ...(supabase ? [realtime] : []), TURNSTILE],
    "frame-src": [TURNSTILE],
    "worker-src": ["'self'", "blob:"],
    "form-action": ["'self'", ...ECPAY],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };
  return Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}
