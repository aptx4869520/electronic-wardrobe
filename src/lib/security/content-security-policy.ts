// The Content-Security-Policy planned for after the move to Supabase Auth (ADR 0094 spike).
// Inline scripts stay allowed: nonces do not fit cacheComponents and partial prerendering, so the policy
// mainly limits where a page may send data (connect, form, images) and who may frame it.
const TURNSTILE = "https://challenges.cloudflare.com";
const ECPAY = ["https://payment.ecpay.com.tw", "https://payment-stage.ecpay.com.tw"];

export function contentSecurityPolicy(supabaseUrl: string): string {
  const supabase = supabaseUrl.replace(/\/+$/, "");
  const realtime = supabase.replace(/^http/, "ws");
  const directives: Record<string, readonly string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", TURNSTILE],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "media-src": ["'self'", "blob:"],
    "connect-src": ["'self'", supabase, realtime, TURNSTILE],
    "frame-src": [TURNSTILE],
    "worker-src": ["'self'", "blob:"],
    "form-action": ["'self'", ...ECPAY],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };
  return Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}
