// "Open Gmail" on the check-your-email screen (2026-11-22): the web mailbox for the big free providers,
// picked from the address's domain. Other domains (work, school, own) get no button, since there is
// no way to know where their mail is read.
export interface MailboxLink {
  // The provider's name; the button reads "Open {name}" in the visitor's language.
  readonly name: string;
  readonly url: string;
}

// Gmail opens on a search for mail from this site, spam included, so a first message that landed
// in spam is still found.
const GMAIL = { name: "Gmail", url: "https://mail.google.com/mail/u/0/#search/from%3Aordrobe.com+in%3Aanywhere" };
const OUTLOOK = { name: "Outlook", url: "https://outlook.live.com/mail/0/" };
const YAHOO = { name: "Yahoo Mail", url: "https://mail.yahoo.com/" };
const ICLOUD = { name: "iCloud Mail", url: "https://www.icloud.com/mail" };

const BY_DOMAIN: Readonly<Record<string, MailboxLink>> = {
  "gmail.com": GMAIL,
  "googlemail.com": GMAIL,
  "outlook.com": OUTLOOK,
  "hotmail.com": OUTLOOK,
  "live.com": OUTLOOK,
  "msn.com": OUTLOOK,
  "yahoo.com": YAHOO,
  "yahoo.com.tw": YAHOO,
  "ymail.com": YAHOO,
  "icloud.com": ICLOUD,
  "me.com": ICLOUD,
  "mac.com": ICLOUD,
};

export function mailboxFor(address: string): MailboxLink | null {
  const domain = address.trim().toLowerCase().split("@").at(-1) ?? "";
  return BY_DOMAIN[domain] ?? null;
}
