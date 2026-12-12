import type { ReactNode } from "react";
import { RevealInputModality } from "@/components/reveal-label/reveal-input-modality";
import { RevealNameTip } from "@/components/reveal-label/reveal-name-tip";
import { RequiredFieldFeedback } from "@/components/required-field/required-field-feedback";
import { SiteHeader } from "@/components/app-shell/site-header";
import { NavigationProgress } from "@/components/page-loading/navigation-progress";
import { AuthSessionProvider } from "@/features/auth/components/auth-session-provider";
import { ChatDock } from "@/features/messages/components/chat-dock";
import styles from "@/components/app-shell/app-shell.module.css";

interface AppShellProps {
  readonly children: ReactNode;
  // "Skip to content" in the page's language.
  readonly skipLabel: string;
}

export function AppShell({ children, skipLabel }: AppShellProps) {
  return (
    <AuthSessionProvider>
      <div className={styles.shell}>
        <RevealInputModality/>
        <RevealNameTip />
        <RequiredFieldFeedback />
        <NavigationProgress />
        <a className={styles.skipLink} href="#main-content">{skipLabel}</a>
        <SiteHeader />
        <main id="main-content">{children}</main>
        <ChatDock />
      </div>
    </AuthSessionProvider>
  );
}
