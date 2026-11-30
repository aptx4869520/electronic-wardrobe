import { z } from "zod";
import { SceneId } from "@/features/library-assets/types";

const referenceId = z.string().regex(/^tryon_[0-9a-f-]{36}$/);
export const TOOL_KINDS = ["model-create", "model-swap", "face-swap", "packshot", "edit", "crop", "reframe", "upscale", "background-remove"] as const;
export type StudioAction = typeof TOOL_KINDS[number] | "video";
export function studioAction(value: string | null): StudioAction { return value === "video" || TOOL_KINDS.includes(value as typeof TOOL_KINDS[number]) ? value as StudioAction : "edit"; }
export const RATIOS = ["1:1", "4:5", "3:4", "9:16", "16:9"] as const;
export const ToolRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("edit"), prompt: z.string().trim().min(3).max(1000), resolution: z.enum(["1k", "2k"]) }),
  z.object({ kind: z.literal("crop"), ratio: z.enum(RATIOS), x: z.number().min(0).max(100), y: z.number().min(0).max(100) }),
  z.object({ kind: z.literal("reframe"), ratio: z.enum(RATIOS), resolution: z.enum(["1k", "2k"]) }),
  z.object({ kind: z.literal("upscale") }),
  z.object({ kind: z.literal("model-create"), backgroundId: SceneId.optional(), prompt: z.string().trim().min(3).max(1000), ratio: z.enum(RATIOS), resolution: z.enum(["1k", "2k"]), referenceId: referenceId.optional() }),
  z.object({ kind: z.literal("model-swap"), prompt: z.string().trim().min(3).max(1000), resolution: z.enum(["1k", "2k"]), referenceId: referenceId.optional() }),
  z.object({ kind: z.literal("face-swap"), referenceId }),
  z.object({ kind: z.literal("packshot") }),
  z.object({ kind: z.literal("background-remove") }),
]);
export type ToolRequest = z.infer<typeof ToolRequestSchema>;
export type ToolKind = ToolRequest["kind"];
export const TOOL_PREFIX = "photo-tool1|";
export const TOOL_COST = { edit: { "1k": 4, "2k": 6 }, reframe: { "1k": 4, "2k": 6 }, "model-create": { "1k": 4, "2k": 6 }, "model-swap": { "1k": 4, "2k": 6 }, "background-remove": 2, "face-swap": 12, packshot: 12, crop: 0, upscale: 12 } as const;
export function toolCost(request: ToolRequest): number {
  if (request.kind === "model-create" || request.kind === "model-swap") return TOOL_COST[request.kind][request.resolution] + (request.referenceId ? 6 : 0);
  return request.kind === "edit" || request.kind === "reframe" ? TOOL_COST[request.kind][request.resolution] : TOOL_COST[request.kind];
}
export const usesAgent = (kind: ToolKind) => kind === "upscale" || kind === "face-swap" || kind === "packshot";
// Fast Agent Images: each operation is <=1 credit, at most eight operations. Reserve 12 points.
// ceil(1.5 points/credit) retains >55% generation margin at Pro yearly's NT$3.699/point and NT$2.475/credit.
export function upscaleCost(credits: number): number {
  if (!Number.isInteger(credits) || credits < 1 || credits > 8) throw new Error("Unexpected Agent usage");
  return Math.max(2, Math.ceil(credits * 1.5));
}
export type PhotoCategory = "try-on" | "upload" | "scene" | ToolKind | "library-model" | "library-scene" | "library-face" | "library-garment";
export function photoCategory(key: string): PhotoCategory {
  const kind=key.split("|")[1]; if(key.startsWith("library1|") && ["model","scene","face","garment"].includes(kind)) return `library-${kind}` as PhotoCategory;
  if (key.startsWith(TOOL_PREFIX)) {
    const kind = key.split("|")[1];
    if (TOOL_KINDS.includes(kind as ToolKind)) return kind as ToolKind;
  }
  return key.startsWith("own1|") ? "upload" : key.startsWith("scene1|") ? "scene" : "try-on";
}
export type ToolResult =
  | { readonly status: "ready"; readonly id: string; readonly cost?: number }
  | { readonly status: "processing"; readonly id: string }
  | { readonly status: "failed"; readonly id: string }
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number }
  | { readonly status: "invalid-input" | "no-photo" | "not-allowed" | "unavailable" | "quota-exceeded" | "site-closed" };
