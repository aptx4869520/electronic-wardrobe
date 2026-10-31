// An account made with an email and password must confirm its address, by the link in the email sent
// when it is made, before it may sign in (owner, 2026-10-31): until then anyone could make a wardrobe
// under an address that is not theirs. Google and email links prove the address by themselves; GitHub
// often leaves it unverified in Firebase, but its sign-in is GitHub's own proof of the person.
export interface EmailClaims {
  readonly email_verified?: boolean;
  readonly firebase?: { readonly sign_in_provider?: string };
}

export function awaitsEmailVerification(claims: EmailClaims): boolean {
  return claims.firebase?.sign_in_provider === "password" && claims.email_verified !== true;
}
