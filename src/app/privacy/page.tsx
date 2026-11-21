import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/features/legal/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy policy — Ordrobe",
  description: "What Ordrobe collects, why, who helps run it, and how to remove your data.",
};

// The privacy policy (proposal 0002, needed to publish the Google sign-in screen). Keep it true to the
// code: when a new outside service gets member data, add it to "Who else handles it".
export default function PrivacyRoute() {
  return (
    <LegalPage translation="/privacy/zh" eyebrow="Privacy" title="Privacy policy" other={{ href: "/terms", label: "terms of service" }}>
      <p>
        Ordrobe is a personal project that helps you keep a record of your clothes, put
        outfits together and try them on. This page says what we collect, what we use it for, and how you
        can see or remove it.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your account.</strong> Your email address, a password if you choose one (stored only as a
          hash by our sign-in service), and, if you sign in with Google or GitHub, the name and profile
          picture they share. We never ask Google or GitHub for anything else.
        </li>
        <li>
          <strong>What you add.</strong> Photos of your clothes and their details (kind, size, colour,
          price, notes), outfits, calendar entries, wishlist items, and the photos you upload for try-ons
          or your pixel character.
        </li>
        <li>
          <strong>What we make for you.</strong> Try-on pictures, mannequin looks and your pixel character.
        </li>
        <li>
          <strong>Friends.</strong> Who you are friends with, requests, blocks and the looks you suggest
          to each other.
        </li>
        <li>
          <strong>Points and payments.</strong> Your points history, plans, and the order number, amount
          and result of each payment. Card details go straight to ECPay; we never see or store them.
        </li>
        <li>
          <strong>Security records.</strong> When a new account is made we keep a one-way scrambled form of
          the network address (not the address itself), used only to count sign-ups over the last day and then cleared, to limit mass sign-ups.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To run your wardrobe: show your clothes and outfits, make try-on pictures, and sync your account.</li>
        <li>To let the friends you choose see what you share with them.</li>
        <li>To take payments, keep your points right, and send a receipt.</li>
        <li>To send the emails sign-in needs: confirmation links, sign-in links and password resets.</li>
        <li>To keep the site safe from abuse.</li>
      </ul>
      <p>
        We do not sell your data, show ads, or use your photos to train AI models. There is no analytics
        or tracking script on the site.
      </p>
      <p>
        To run the service, the site&apos;s administrator can see a list of accounts: name and picture,
        email address, when the account was made and last signed in, how it signs in, how many pieces it
        holds and its points. The administrator does not see your photos or pieces through this list.
      </p>

      <h2>Who else handles it</h2>
      <p>These services do part of the work for us and only get what that part needs:</p>
      <ul>
        <li><strong>Supabase</strong>: accounts and sign-in, the database and stored photos.</li>
        <li><strong>Vercel</strong>: hosts the website. It also tells us your country, used only to show prices in your currency.</li>
        <li><strong>Cloudflare Turnstile</strong>: the check that you are a person, on sign-in forms.</li>
        <li><strong>Replicate</strong> and <strong>FASHN</strong>: AI models that cut out clothes, make try-on pictures and draw your pixel character. They receive the photos needed for each request.</li>
        <li><strong>ECPay</strong>: card and other payments.</li>
        <li><strong>Resend</strong>: sends our emails.</li>
        <li><strong>Google</strong> and <strong>GitHub</strong>: only if you choose to sign in with them.</li>
      </ul>
      <p>Some of these services are outside Taiwan, so your data may be processed in other countries.</p>

      <h2>Cookies and browser storage</h2>
      <p>
        We use cookies only to keep you signed in. The site also remembers small things in your browser,
        such as which notices you have already seen. Cloudflare Turnstile may set its own cookie for the
        person check.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account and what you add stay until you delete them or ask us to delete your account.</li>
        <li>The photo for your pixel character is used once to draw it and is not kept.</li>
        <li>Payment records are kept as long as the law requires for accounting.</li>
      </ul>

      <h2>Your choices</h2>
      <p>
        You can delete clothes, outfits and photos yourself at any time. To get a copy of your data,
        correct it, stop us using it, or delete your whole account, <ContactLine />. We will reply within 30
        days. These are your rights under Taiwan&apos;s Personal Data Protection Act and similar laws.
      </p>

      <h2>Children</h2>
      <p>The site is not meant for children under 13, and we do not knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we will update the date at the top. For important changes we will tell you on the site or by email. If the English and Chinese versions differ, the Chinese version applies.</p>
    </LegalPage>
  );
}
