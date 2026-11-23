import "server-only";
import { createClient } from "@supabase/supabase-js";

// The doorbell (ADR 0094 item 3, ADR 0095 item 3): after a message is stored, the server rings the
// recipient's private Realtime channel "inbox:<Supabase user id>". The ring carries nothing; the browser
// then asks the server for what is new. Only the server's secret key may send on the channel (the
// realtime.messages policy lets members listen only). A ring that fails is not an error: the menu also
// checks now and then.
export const RING_EVENT = "ring";
export const inboxTopic = (supabaseUserId: string) => `inbox:${supabaseUserId}`;

export async function ringInbox(supabaseUserId: string | null): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUserId || !url || !key) return;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const channel = client.channel(inboxTopic(supabaseUserId), { config: { private: true } });
  try {
    const sent = await channel.httpSend(RING_EVENT, {});
    if (!sent.success) console.warn("Inbox ring refused:", sent.status);
  } catch (error) {
    console.warn("Inbox ring failed:", (error as Error)?.name, (error as Error)?.message);
  } finally {
    await client.removeChannel(channel);
  }
}
