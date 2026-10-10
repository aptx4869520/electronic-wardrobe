"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import styles from "@/components/app-shell/app-shell.module.css";

export function AuthNavAction() {
  const pathname = usePathname();
  const { status } = useAuthSession();

  if (status === "loading") {
    return <span className={styles.authActionPlaceholder} aria-hidden="true">Profile</span>;
  }

  const isAuthenticated = status === "authenticated";
  const returnPath = pathname === "/login" ? "/profile" : pathname;
  const href = isAuthenticated ? "/profile" : `/login?next=${encodeURIComponent(returnPath)}`;
  const label = isAuthenticated ? "Profile" : "Log in";

  return (
    <Link
      className={styles.headerAction}
      href={href}
      aria-current={isAuthenticated && pathname === "/profile" ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
