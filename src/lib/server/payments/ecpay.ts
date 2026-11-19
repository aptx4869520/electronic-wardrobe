import { createHash, timingSafeEqual } from "node:crypto";

// ECPay (綠界) 全方位金流 AIO (ADR 0082). Read 2026-11-17 on developers.ecpay.com.tw:
// AioCheckOut V5 (?p=2862, 2866, 2868), CheckMacValue (?p=2902), payment and periodic notifications
// (?p=2878, 5631), CreditCardPeriodAction (?p=2900), test merchant (?p=2856).
// The checkout is a form the member's browser posts to ECPay; nothing about a card reaches this site.

export interface EcpayConfig {
  readonly merchantId: string;
  readonly hashKey: string;
  readonly hashIv: string;
  // ECPay's test environment (payment-stage): no real charge.
  readonly stage: boolean;
}

// ECPAY_MERCHANT_ID, ECPAY_HASH_KEY, ECPAY_HASH_IV (server-only) and ECPAY_MODE ("production" for real
// payments; anything else is ECPay's test environment). Null when not configured.
export function readEcpayConfig(environment: Readonly<Record<string, string | undefined>> = process.env): EcpayConfig | null {
  const merchantId = environment.ECPAY_MERCHANT_ID?.trim();
  const hashKey = environment.ECPAY_HASH_KEY?.trim();
  const hashIv = environment.ECPAY_HASH_IV?.trim();
  if (!merchantId || !hashKey || !hashIv) return null;
  return { merchantId, hashKey, hashIv, stage: environment.ECPAY_MODE?.trim() !== "production" };
}

const host = (config: Pick<EcpayConfig, "stage">) =>
  config.stage ? "https://payment-stage.ecpay.com.tw" : "https://payment.ecpay.com.tw";

export const checkoutUrl = (config: Pick<EcpayConfig, "stage">) => `${host(config)}/Cashier/AioCheckOut/V5`;
export const periodActionUrl = (config: Pick<EcpayConfig, "stage">) => `${host(config)}/Cashier/CreditCardPeriodAction`;

// .NET's HttpUtility.UrlEncode, lower-cased, as ECPay computes it: spaces as "+", and - _ . ! * ( )
// left as they are; everything else percent-encoded.
function dotNetUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, "+")
    .replace(/'/g, "%27")
    .replace(/~/g, "%7e")
    .toLowerCase();
}

// Sort by name (case-insensitive, as ECPay does), wrap in HashKey and HashIV, URL-encode, lower-case,
// SHA-256, upper-case. CheckMacValue itself is left out.
export function checkMacValue(params: Readonly<Record<string, string | number>>, config: Pick<EcpayConfig, "hashKey" | "hashIv">): string {
  const pairs = Object.entries(params)
    .filter(([name]) => name !== "CheckMacValue")
    .sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join("&");
  const raw = `HashKey=${config.hashKey}&${pairs}&HashIV=${config.hashIv}`;
  return createHash("sha256").update(dotNetUrlEncode(raw)).digest("hex").toUpperCase();
}

// Whether a notification (or a result the browser brings back) was signed with our key.
export function isSignedByEcpay(params: Readonly<Record<string, string>>, config: Pick<EcpayConfig, "hashKey" | "hashIv">): boolean {
  const given = params.CheckMacValue;
  if (typeof given !== "string" || !/^[0-9A-Fa-f]{64}$/.test(given)) return false;
  const expected = Buffer.from(checkMacValue(params, config), "utf8");
  return timingSafeEqual(Buffer.from(given.toUpperCase(), "utf8"), expected);
}

// "2026/11/17 13:05:09" in Taiwan's time, as MerchantTradeDate wants it.
export function ecpayDate(at: Date): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(at).map((part) => [part.type, part.value]));
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export interface CheckoutOrder {
  readonly merchantTradeNo: string;
  readonly at: Date;
  readonly amountNtd: number;
  // ECPay forbids special characters in TradeDesc; ItemName joins items with "#".
  readonly itemName: string;
  readonly tradeDesc: string;
  // Where ECPay posts the result (server to server), and where it sends the member's browser after.
  readonly returnUrl: string;
  readonly orderResultUrl: string;
  readonly clientBackUrl: string;
  // A recurring card payment (定期定額): charged every month or year.
  readonly period?: { readonly type: "M" | "Y"; readonly execTimes: number; readonly returnUrl: string };
}

export interface CheckoutForm {
  readonly action: string;
  readonly fields: Readonly<Record<string, string>>;
}

export function checkoutForm(order: CheckoutOrder, config: EcpayConfig): CheckoutForm {
  const params: Record<string, string> = {
    MerchantID: config.merchantId,
    MerchantTradeNo: order.merchantTradeNo,
    MerchantTradeDate: ecpayDate(order.at),
    PaymentType: "aio",
    TotalAmount: String(order.amountNtd),
    TradeDesc: order.tradeDesc,
    ItemName: order.itemName,
    ReturnURL: order.returnUrl,
    OrderResultURL: order.orderResultUrl,
    ClientBackURL: order.clientBackUrl,
    ChoosePayment: "Credit",
    EncryptType: "1",
    NeedExtraPaidInfo: "N",
    // ECPay's page in English, like the site (?p=2862: CHT by default; ENG, KOR, JPN, CHI).
    Language: "ENG",
  };
  if (order.period) {
    Object.assign(params, {
      PeriodAmount: String(order.amountNtd),
      PeriodType: order.period.type,
      Frequency: "1",
      ExecTimes: String(order.period.execTimes),
      PeriodReturnURL: order.period.returnUrl,
    });
  }
  return { action: checkoutUrl(config), fields: { ...params, CheckMacValue: checkMacValue(params, config) } };
}

export type PeriodActionResult = { readonly ok: true } | { readonly ok: false; readonly code: string; readonly message: string };

// Ends a recurring payment's later charges (Action=Cancel); it cannot be undone. An order ECPay already
// stopped (RtnCode 90100149) counts as ended.
export async function cancelRecurring(
  merchantTradeNo: string,
  config: EcpayConfig,
  fetchImpl: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<PeriodActionResult> {
  const params: Record<string, string> = {
    MerchantID: config.merchantId,
    MerchantTradeNo: merchantTradeNo,
    Action: "Cancel",
    TimeStamp: String(Math.floor(now().getTime() / 1000)),
  };
  const response = await fetchImpl(periodActionUrl(config), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, CheckMacValue: checkMacValue(params, config) }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  const result = Object.fromEntries(new URLSearchParams(text));
  const code = result.RtnCode ?? String(response.status);
  if (code === "1" || code === "90100149") return { ok: true };
  return { ok: false, code, message: result.RtnMsg ?? "" };
}

// ECPay's acknowledgement: anything else and it posts the notification again.
export const ECPAY_ACK = "1|OK";
