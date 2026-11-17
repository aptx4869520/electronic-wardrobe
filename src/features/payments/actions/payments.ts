"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isProduct } from "@/features/credits/pricing";
import { paymentServiceFor } from "@/features/payments/server/payment-service-for";

// Buying points and plans (ADR 0082). The member comes from the verified session only; the browser
// names a product, and its price is the server's.

export type CheckoutActionResult =
  // The signed form the browser posts to ECPay.
  | { readonly status: "form"; readonly action: string; readonly fields: Readonly<Record<string, string>> }
  | { readonly status: "has-plan" | "sign-in-required" | "unavailable" | "invalid" };

export async function startCheckout(product: unknown): Promise<CheckoutActionResult> {
  if (!isProduct(product)) return { status: "invalid" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { status: "sign-in-required" };
  if (session.kind !== "authenticated") return { status: "unavailable" };
  const payments = await paymentServiceFor();
  if (!payments) return { status: "unavailable" };
  try {
    const result = await payments.startCheckout(session.context.workspaceId, product);
    return result.kind === "form" ? { status: "form", action: result.form.action, fields: result.form.fields } : { status: "has-plan" };
  } catch (error) {
    console.warn("Checkout could not start:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export type CancelPlanResult = { readonly status: "canceled" | "no-plan" | "failed" | "sign-in-required" | "unavailable" };

// Stops the member's plan from renewing; its points continue until the period paid for ends.
export async function cancelPlan(): Promise<CancelPlanResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") return { status: "sign-in-required" };
  if (session.kind !== "authenticated") return { status: "unavailable" };
  const payments = await paymentServiceFor();
  if (!payments) return { status: "unavailable" };
  try {
    const status = await payments.cancelPlan(session.context.workspaceId);
    revalidatePath("/plans");
    return { status };
  } catch (error) {
    console.warn("Plan could not be cancelled:", (error as Error)?.name, (error as Error)?.message);
    return { status: "unavailable" };
  }
}
