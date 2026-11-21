# ADR 0096: Name the product Ordrobe and move to its own domain

Date: 2026-11-21

## Status

Accepted by the owner on 2026-11-21 ("同意用 Ordrobe 都買好了").

## Context

"Electronic Wardrobe" describes a category, so it is hard to remember, hard to protect as a mark, and
competes with every search for wardrobe furniture and closet apps. The site also needs its own domain:
`vercel.app` cannot receive mail (a support address), Resend needs a verified domain for receipts
(ADR 0085) and for Supabase Auth's custom SMTP (ADR 0094), and Google needs the privacy policy on an
authorized domain before its sign-in screen can be published. Changing now is cheapest: no members,
and the production OAuth apps, Turnstile and Supabase URLs were not finished yet.

The owner described the audience as people who sort their clothes almost compulsively, like things
clean and simple, are demanding about fashion, independent and quiet.

## Decision

1. The product is **Ordrobe** (order + wardrobe). Shortlist was Stillwear, Closetnote and Ordrobe.
   Checked 2026-11-21: no identical mark in the USPTO search or the TIPO text-similarity search (first
   page); nearest are ORDR (security SaaS, class 42) and ORDR APPAREL (class 25), judged different in
   look and sound. Stillwear lost on a crowded "STILL" field in Taiwan class 25 and a taken `.com`;
   Closetnote on being descriptive. Not a legal clearance: check with a professional before filing.
2. Domain `ordrobe.com`, bought by the owner at Cloudflare Registrar (DNS on Cloudflare). The site stays
   on Vercel. Mail: Cloudflare Email Routing forwards `support@ordrobe.com` to the owner; Resend sends
   from the same domain. The support address is set as `CONTACT_EMAIL`, never written in the repo.
3. Instagram `@ordrobe` is taken by an empty account; use a variant such as `@ordrobe.app`.
4. The repository, branch names and internal identifiers keep "electronic-wardrobe"; only what members
   see changes. Earlier ADRs keep the old name as history.

## Consequences

- Phase 4 of proposal 0002 uses `https://ordrobe.com` for the OAuth apps, Google's authorized domains,
  Turnstile hostnames and Supabase's Site URL instead of `electronic-wardrobe-01.vercel.app`.
- The old `vercel.app` address keeps working until production moves; it should then redirect to
  `ordrobe.com`.
- A Chinese name ("衣序" was suggested) is not decided.
