import sharp from "sharp";
import { BackgroundRemovalUnavailableError, type BackgroundRemover, type PieceDetails } from "@/lib/server/media/background-remover";

const API = "https://api.fashn.ai/v1";
export const PACKSHOT_REMOVER_VERSION = "fashn-packshot-flatlay-1k-balanced-bg-v1";

// The packshot's instructions. A member's shape note (ADR 0075) names what the model would otherwise
// redraw as the common shape, such as a long panel seen only below the hem; one test on an
// asymmetric coat kept the panel with a note and lost it without (2026-11-13).
// The colour and material the member chose for the piece (owner, 2026-11-16) are named as what the
// photo shows, to keep, not as a colour to paint: a chosen name ("Black") can be broader than the
// cloth's own shade (a near-black navy), and an instruction to make it that colour could recolour it.
export function packshotPrompt(role: "front" | "back", note?: string | null, piece?: PieceDetails | null): string {
  const side = role === "back" ? "BACK" : "FRONT";
  const base = `Create one clean, isolated flat-lay catalog packshot of this single product on plain white. Keep the ${side} view exactly as shown; never turn a back into a front or invent unseen sides. Keep the whole product in frame with a small margin, naturally straight sleeves or legs, no cropping or perspective tilt. Remove people, hangers, clips, hooks and surrounding objects. Preserve the actual silhouette, proportions, colours, prints, logos, lettering, seams, buttons, pockets and fabric; do not redesign or add details. For shoes keep the photographed pair; for bags preserve handles and straps. No floor shadow, props, labels or frames.`;
  const described = describePiece(piece);
  const withPiece = described ? `${base} ${described}` : base;
  return note ? `${withPiece} Shape note from the owner, which must be kept: ${/[.!?]$/.test(note) ? note : `${note}.`} Every part the note names belongs to the garment, not to the background or a shadow; keep it in full.` : withPiece;
}

// One line of plain words, short enough for a prompt; null when nothing is left.
const PIECE_DETAIL_MAX = 60;
function detail(value: string | null | undefined): string | null {
  const text = (value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/[.;:]+/g, " ").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, PIECE_DETAIL_MAX).toLowerCase() : null;
}

function describePiece(piece: PieceDetails | null | undefined): string | null {
  const color = detail(piece?.color);
  const material = detail(piece?.material);
  if (!color && !material) return null;
  const named = [color ? `colour ${color}` : null, material ? `material ${material}` : null].filter(Boolean).join(", ");
  const keep = [color ? "its true colour as photographed" : null, material ? `the look of ${material} (its weave, sheen and texture)` : null]
    .filter(Boolean).join(" and ");
  return `The owner lists this piece as ${named}. Keep ${keep}; do not recolour it or change the fabric.`;
}

export interface FashnPackshotOptions {
  readonly apiKey: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
  readonly timeoutMs?: number;
}

// Official FASHN SDK PackshotRequest: product_image + optional prompt/ratio/mode/format.
// Packshot produces a catalog image; background-remove guarantees a transparent display asset.
export function createFashnPackshotRemover(options: FashnPackshotOptions): BackgroundRemover {
  const request = options.fetch ?? fetch;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const now = options.now ?? Date.now;
  return {
    version: PACKSHOT_REMOVER_VERSION, reframesSubject: true,
    async removeBackground(source, context) {
      const deadline = now() + (options.timeoutMs ?? 75_000);
      const signal = () => {
        const remaining = deadline - now();
        if (remaining <= 0) throw new Error("timeout");
        return AbortSignal.timeout(remaining);
      };
      const headers = { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json", "User-Agent": "electronic-wardrobe/1.0" };
      async function predict(model: string, inputs: Record<string, unknown>): Promise<string> {
        const response = await request(`${API}/run`, { method: "POST", headers, signal: signal(), body: JSON.stringify({ model_name: model, inputs }) });
        if (!response.ok) throw new Error("start refused");
        const started = await response.json() as { id?: unknown };
        if (typeof started.id !== "string" || !started.id) throw new Error("missing prediction");
        while (true) {
          const checked = await request(`${API}/status/${encodeURIComponent(started.id)}`, { headers, signal: signal() });
          if (!checked.ok) throw new Error("status refused");
          const state = await checked.json() as { status?: string; output?: unknown };
          if (["failed", "canceled", "time_out"].includes(state.status ?? "")) throw new Error("prediction failed");
          if (state.status === "completed") {
            const output = Array.isArray(state.output) ? state.output[0] : null;
            if (typeof output !== "string" || !output.startsWith("https://")) throw new Error("missing output");
            return output;
          }
          if (!["starting", "in_queue", "processing"].includes(state.status ?? "")) throw new Error("unknown status");
          if (deadline - now() <= 1200) throw new Error("timeout");
          await sleep(1200);
        }
      }
      try {
        const packshot = await predict("packshot", {
          product_image: source, aspect_ratio: "1:1", generation_mode: "balanced", resolution: "1k", num_images: 1, output_format: "png", seed: 42,
          prompt: packshotPrompt(context?.role ?? "front", context?.note, context?.piece),
        });
        const cutout = await predict("background-remove", { image: packshot });
        // An output URL receives no API key. Bound the response before decoding it.
        const output = await request(cutout, { signal: signal(), headers: { "User-Agent": "electronic-wardrobe/1.0" } });
        if (!output.ok || !output.body) throw new Error("download failed");
        const chunks: Uint8Array[] = []; let size = 0;
        const reader = output.body.getReader();
        try {
          while (true) {
            const { value, done } = await reader.read(); if (done) break;
            size += value.byteLength; if (size > 20 * 1024 * 1024) throw new Error("output too large");
            chunks.push(value);
          }
        } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
        const bytes = Buffer.concat(chunks);
        const image = sharp(bytes, { limitInputPixels: 20_000_000 }); const metadata = await image.metadata();
        if (metadata.format !== "png" || !metadata.hasAlpha) throw new Error("not a transparent PNG");
        const stats = await image.stats();
        if ((stats.channels[3]?.min ?? 255) >= 240) throw new Error("opaque output");
        return new Uint8Array(bytes);
      } catch { throw new BackgroundRemovalUnavailableError("FASHN packshot could not finish"); }
    },
  };
}
