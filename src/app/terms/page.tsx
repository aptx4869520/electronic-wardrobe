import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/features/legal/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of service — Electronic Wardrobe",
  description: "The rules for using Electronic Wardrobe, its points and plans.",
};

// The terms of service (proposal 0002). Points rules must match the Plans page (ADR 0082, 0084).
export default function TermsRoute() {
  return (
    <LegalPage translation="/terms/zh" eyebrow="Terms" title="Terms of service" other={{ href: "/privacy", label: "privacy policy" }}>
      <p>
        These terms apply when you use Electronic Wardrobe. By creating an account or using the site you
        agree to them. If you do not agree, please do not use the site.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>One account per person. Keep your sign-in details to yourself; you are responsible for what is done with your account.</li>
        <li>Give a real email address you can read: we use it for sign-in links, confirmations and receipts.</li>
        <li>You can stop using the site at any time and ask us to delete your account (see the <Link href="/privacy">privacy policy</Link>).</li>
      </ul>

      <h2>What you upload</h2>
      <ul>
        <li>Your photos and notes stay yours. You let us store them, process them and show them to you and to the friends you share with, only to run the site.</li>
        <li>Only upload photos you have the right to use. Upload photos of other people only with their permission.</li>
        <li>Do not upload anything illegal, sexual, hateful or meant to harm someone, and do not use the site to harass other members.</li>
        <li>We may remove content or close an account that breaks these rules.</li>
      </ul>

      <h2>AI pictures</h2>
      <p>
        Try-on pictures, mannequin looks and pixel characters are made by AI models. They show roughly how
        something might look, not an exact fit, colour or size, and they can get things wrong. Do not
        rely on them alone when buying clothes.
      </p>

      <h2>Points, plans and payments</h2>
      <ul>
        <li>Some features cost points. Prices, what each plan includes and what each feature costs are shown on the <Link href="/plans">Plans</Link> page before you pay.</li>
        <li>Prices are charged in New Taiwan dollars through ECPay. Prices in other currencies are estimates.</li>
        <li>A plan is a single payment for the period you choose. It does not renew by itself.</li>
        <li>Bought points never expire. Points have no cash value and cannot be moved to another account.</li>
        <li>If a feature fails, the points it used are given back automatically.</li>
        <li>Points and plans are digital services that start as soon as you pay, so before paying you tick to agree that the 7-day cancellation right for distance sales does not apply, as Taiwan&apos;s consumer rules allow. If a payment went wrong, <ContactLine /> and we will sort it out.</li>
      </ul>

      <h2>The service</h2>
      <ul>
        <li>The site is provided as it is. We work to keep it running and your data safe, but we cannot promise it will always be available or free of errors.</li>
        <li>We may change or stop features. If we close the site, we will tell you in advance so you can save what you need.</li>
        <li>As far as the law allows, we are not liable for indirect losses from using the site.</li>
      </ul>

      <h2>Changes and law</h2>
      <p>
        We may update these terms and will change the date at the top; for important changes we will tell
        you on the site or by email. These terms follow the laws of Taiwan (Republic of China). If the
        English and Chinese versions differ, the Chinese version applies. For questions, <ContactLine />.
      </p>
    </LegalPage>
  );
}
