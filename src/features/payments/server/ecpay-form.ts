import "server-only";

// ECPay posts application/x-www-form-urlencoded; every value is read as text, at most 64 fields.
export async function readEcpayForm(request: Request): Promise<Record<string, string> | null> {
  try {
    const form = await request.formData();
    const fields: Record<string, string> = {};
    let count = 0;
    for (const [name, value] of form.entries()) {
      if (typeof value !== "string" || (count += 1) > 64) return null;
      fields[name] = value;
    }
    return fields;
  } catch {
    return null;
  }
}

export const ecpayText = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
