"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// While ECPay has not told us the result yet, read the page again every few seconds (a minute at most).
export function PaymentResultRefresh() {
  const router = useRouter();
  useEffect(() => {
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      if (count > 20) window.clearInterval(timer);
      else router.refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
