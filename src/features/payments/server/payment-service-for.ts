import "server-only";
import { headers } from "next/headers";
import { createPaymentService, type PaymentService } from "@/features/payments/services/payment-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { readEcpayConfig } from "@/lib/server/payments/ecpay";

// The site's address for ECPay's callbacks: SITE_URL when set (production should set it), else the
// address this request came to.
async function siteUrl(): Promise<string | null> {
  const configured = process.env.SITE_URL?.trim();
  if (configured) return configured;
  const incoming = await headers();
  const host = incoming.get("x-forwarded-host") ?? incoming.get("host");
  if (!host) return null;
  const protocol = incoming.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${protocol}://${host}`;
}

// Payments, or null when ECPay is not configured (ADR 0082).
export async function paymentServiceFor(): Promise<PaymentService | null> {
  const config = readEcpayConfig();
  const baseUrl = config ? await siteUrl() : null;
  if (!config || !baseUrl) return null;
  return createPaymentService({ run: runPostgresTransaction, config, baseUrl });
}

// For ECPay's notifications, which need no site address.
export function paymentNotificationsFor(): PaymentService | null {
  const config = readEcpayConfig();
  return config ? createPaymentService({ run: runPostgresTransaction, config, baseUrl: "http://localhost" }) : null;
}

export const paymentsConfigured = () => readEcpayConfig() !== null;
