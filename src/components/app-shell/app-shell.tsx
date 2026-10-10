import type { ReactNode } from "react";
import { SiteFooter } from "@/components/app-shell/site-footer";
import { SiteHeader } from "@/components/app-shell/site-header";
import { AuthSessionProvider } from "@/features/auth/components/auth-session-provider";
import styles from "@/components/app-shell/app-shell.module.css";

interface AppShellProps { readonly children: ReactNode; }

export function AppShell({ children }: AppShellProps) {
  return (
    <AuthSessionProvider>
      <div className={styles.shell}>
        <a className={styles.skipLink} href="#main-content">Skip to content</a>
        <SiteHeader />
        <main id="main-content">{children}</main>
        <SiteFooter />
      </div>
    </AuthSessionProvider>
  );
}
