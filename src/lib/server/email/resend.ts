// Sending email with Resend (ADR 0085). Read 2026-11-19 on resend.com/docs: POST /emails with a Bearer
// key; `from` as "Name <address@domain>" on a verified domain; an Idempotency-Key header is kept for
// 24 hours, so a retried send with the same key goes out once.

export interface EmailConfig {
  readonly apiKey: string;
  // "Electronic Wardrobe <no-reply@your-domain>", on a domain verified in Resend.
  readonly from: string;
}

// RESEND_API_KEY and EMAIL_FROM (server-only). Null when either is missing: no email is sent.
export function readEmailConfig(environment: Readonly<Record<string, string | undefined>> = process.env): EmailConfig | null {
  const apiKey = environment.RESEND_API_KEY?.trim();
  const from = environment.EMAIL_FROM?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

export interface OutgoingEmail {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  // At most 256 characters; the same key within 24 hours sends nothing more.
  readonly idempotencyKey: string;
}

export type SendResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly status: number; readonly message: string };

export async function sendEmail(email: OutgoingEmail, config: EmailConfig, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
      "idempotency-key": email.idempotencyKey.slice(0, 256),
    },
    body: JSON.stringify({ from: config.from, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => ({}))) as { id?: unknown; message?: unknown };
  if (response.ok && typeof body.id === "string") return { ok: true, id: body.id };
  return { ok: false, status: response.status, message: typeof body.message === "string" ? body.message.slice(0, 200) : "" };
}
