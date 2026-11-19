import { describe, expect, it, vi } from "vitest";
import {
  cancelRecurring,
  checkMacValue,
  checkoutForm,
  ecpayDate,
  isSignedByEcpay,
  readEcpayConfig,
} from "@/lib/server/payments/ecpay";

// ECPay's published test merchant (developers.ecpay.com.tw/?p=2856) and CheckMacValue example (?p=2902).
const TEST = { merchantId: "3002607", hashKey: "pwFHCqoQZGmho4w6", hashIv: "EkRm7iFT261dpevs", stage: true };

describe("ECPay AIO", () => {
  it("computes CheckMacValue as ECPay's published example", () => {
    expect(checkMacValue({
      ChoosePayment: "ALL",
      EncryptType: 1,
      ItemName: "Apple iphone 15",
      MerchantID: "3002607",
      MerchantTradeDate: "2023/03/12 15:30:23",
      MerchantTradeNo: "ecpay20230312153023",
      PaymentType: "aio",
      ReturnURL: "https://www.ecpay.com.tw/receive.php",
      TotalAmount: 30000,
      TradeDesc: "促銷方案",
    }, TEST)).toBe("6C51C9E6888DE861FD62FB1DD17029FC742634498FD813DC43D4243B5685B840");
  });

  it("checks a notification's signature, and refuses a changed one", () => {
    const fields = { MerchantID: "3002607", MerchantTradeNo: "EW1", RtnCode: "1", TradeAmt: "350", RtnMsg: "交易成功" };
    const signed = { ...fields, CheckMacValue: checkMacValue(fields, TEST) };
    expect(isSignedByEcpay(signed, TEST)).toBe(true);
    expect(isSignedByEcpay({ ...signed, CheckMacValue: signed.CheckMacValue.toLowerCase() }, TEST)).toBe(true);
    expect(isSignedByEcpay({ ...signed, TradeAmt: "1" }, TEST)).toBe(false);
    expect(isSignedByEcpay({ ...fields, CheckMacValue: "nope" }, TEST)).toBe(false);
    expect(isSignedByEcpay(signed, { ...TEST, hashKey: "other" })).toBe(false);
  });

  it("builds a signed card checkout, recurring when asked, in Taiwan's time", () => {
    const at = new Date("2026-11-17T05:05:09Z");
    expect(ecpayDate(at)).toBe("2026/11/17 13:05:09");
    const order = {
      merchantTradeNo: "EWabc123", at, amountNtd: 199, itemName: "Monthly plan", tradeDesc: "Electronic Wardrobe",
      returnUrl: "https://example.test/notify", orderResultUrl: "https://example.test/result", clientBackUrl: "https://example.test/plans",
    };
    const once = checkoutForm(order, TEST);
    expect(once.action).toBe("https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5");
    expect(once.fields).toMatchObject({ ChoosePayment: "Credit", PaymentType: "aio", TotalAmount: "199", EncryptType: "1", Language: "ENG" });
    expect(once.fields.PeriodType).toBeUndefined();
    expect(isSignedByEcpay(once.fields, TEST)).toBe(true);
    const recurring = checkoutForm({ ...order, period: { type: "M", execTimes: 99, returnUrl: "https://example.test/period" } }, { ...TEST, stage: false });
    expect(recurring.action).toBe("https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5");
    expect(recurring.fields).toMatchObject({ PeriodAmount: "199", PeriodType: "M", Frequency: "1", ExecTimes: "99" });
    expect(isSignedByEcpay(recurring.fields, TEST)).toBe(true);
  });

  it("reads its settings from the environment, on the test environment unless told otherwise", () => {
    expect(readEcpayConfig({})).toBeNull();
    const env = { ECPAY_MERCHANT_ID: " 3002607 ", ECPAY_HASH_KEY: "k", ECPAY_HASH_IV: "v" };
    expect(readEcpayConfig(env)).toEqual({ merchantId: "3002607", hashKey: "k", hashIv: "v", stage: true });
    expect(readEcpayConfig({ ...env, ECPAY_MODE: "production" })?.stage).toBe(false);
  });

  it("cancels a recurring order, and takes an order ECPay already stopped as cancelled", async () => {
    const reply = (body: string) => vi.fn(async () => new Response(body));
    const ok = reply("RtnCode=1&RtnMsg=OK");
    expect(await cancelRecurring("EWabc", TEST, ok as unknown as typeof fetch, () => new Date(1_700_000_000_000))).toEqual({ ok: true });
    const [url, init] = (ok.mock.calls[0] as unknown as [string, RequestInit]);
    expect(url).toBe("https://payment-stage.ecpay.com.tw/Cashier/CreditCardPeriodAction");
    const sent = Object.fromEntries(new URLSearchParams(String(init.body)));
    expect(sent).toMatchObject({ MerchantID: "3002607", MerchantTradeNo: "EWabc", Action: "Cancel", TimeStamp: "1700000000" });
    expect(isSignedByEcpay(sent, TEST)).toBe(true);
    expect(await cancelRecurring("EWabc", TEST, reply("RtnCode=90100149&RtnMsg=disabled") as unknown as typeof fetch)).toEqual({ ok: true });
    expect(await cancelRecurring("EWabc", TEST, reply("RtnCode=10100050&RtnMsg=bad") as unknown as typeof fetch))
      .toEqual({ ok: false, code: "10100050", message: "bad" });
  });
});
