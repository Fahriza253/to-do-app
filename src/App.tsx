import { useEffect, useMemo, useState } from "react";
import type { AppServices } from "./application/index.ts";
import type { Locale, ThemeMode } from "./domain/index.ts";
import { AppShell } from "./ui/components/AppShell.tsx";
import type { UndoSnackbarState } from "./ui/components/Snackbar.tsx";
import { I18nProvider, useI18n } from "./ui/i18n/i18n.tsx";
import { UpdateSnackbar } from "./ui/pwa/UpdateSnackbar.tsx";
import { usePWAUpdate } from "./ui/pwa/use-pwa-update.ts";
import { useThemeAndLocaleEffect } from "./ui/theme/use-theme.ts";
import { formatFeedback } from "./ui/workspace/format-feedback.ts";
import { useWorkspaceSession } from "./ui/workspace/use-workspace-session.ts";

function WorkspaceLoadError({ onRetry }: { readonly onRetry: () => void }) {
  const { t } = useI18n();

  return (
    <main
      role="alert"
      className="flex h-full w-full items-center justify-center bg-[var(--color-bg-canvas)] px-6 text-[var(--color-text-primary)]"
    >
      <div className="w-full max-w-md text-center">
        <h1 className="text-xl font-semibold">
          {t("app.storageUnavailableTitle")}
        </h1>
        <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
          {t("app.storageUnavailableBody")}
        </p>
        <button
          type="button"
          className="mt-6 min-h-[var(--size-control)] rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 text-[var(--color-text-on-accent)] hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          onClick={onRetry}
        >
          {t("app.retry")}
        </button>
      </div>
    </main>
  );
}

/**
 * Root UI component wired to WorkspaceSession over async AppServices.
 */
export function App({ services }: { readonly services: AppServices }) {
  const { state, session } = useWorkspaceSession(services);
  const { needRefresh, applyUpdate, dismissUpdate } = usePWAUpdate();
  const [announcement, setAnnouncement] = useState("");

  const currentTheme: ThemeMode = state.bootstrap?.settings.theme ?? "system";
  const fallbackLocale: Locale =
    typeof navigator !== "undefined" &&
    navigator.language.toLowerCase().startsWith("id")
      ? "id"
      : "en";
  const currentLocale: Locale =
    state.bootstrap?.settings.locale ?? fallbackLocale;

  useThemeAndLocaleEffect(currentTheme, currentLocale);

  const announcementId = state.announcement?.id ?? null;
  const announcementFeedback = state.announcement?.feedback ?? null;
  useEffect(() => {
    if (announcementId === null || announcementFeedback === null) return;
    const text = formatFeedback(currentLocale, announcementFeedback);
    if (!text) return;
    setAnnouncement("");
    const rafId = requestAnimationFrame(() => setAnnouncement(text));
    return () => cancelAnimationFrame(rafId);
  }, [announcementId, announcementFeedback, currentLocale]);

  const snackbar: UndoSnackbarState | null = useMemo(() => {
    if (!state.snackbar) return null;
    return {
      id: state.snackbar.id,
      message: formatFeedback(currentLocale, state.snackbar.feedback),
      onUndo: state.snackbar.onUndo,
    };
  }, [state.snackbar, currentLocale]);

  return (
    <I18nProvider locale={currentLocale}>
      {state.loadError ? (
        <WorkspaceLoadError onRetry={() => void session.refreshAll()} />
      ) : state.bootstrap && state.schedulePresets ? (
        <>
          <AppShell
            state={state}
            session={session}
            snackbar={snackbar}
            announcement={announcement}
          />
          <UpdateSnackbar
            visible={needRefresh}
            onReload={() => void applyUpdate()}
            onDismiss={dismissUpdate}
          />
        </>
      ) : null}
    </I18nProvider>
  );
}

export default App;
