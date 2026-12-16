import { useEffect, useMemo, useState } from 'react';
import type { AppServices } from './application/index.ts';
import type { Locale, ThemeMode } from './domain/index.ts';
import { AppShell } from './ui/components/AppShell.tsx';
import type { UndoSnackbarState } from './ui/components/Snackbar.tsx';
import { I18nProvider } from './ui/i18n/i18n.tsx';
import { UpdateSnackbar } from './ui/pwa/UpdateSnackbar.tsx';
import { usePWAUpdate } from './ui/pwa/use-pwa-update.ts';
import { useThemeAndLocaleEffect } from './ui/theme/use-theme.ts';
import { formatFeedback } from './ui/workspace/format-feedback.ts';
import { useWorkspaceSession } from './ui/workspace/use-workspace-session.ts';

/**
 * Root UI component wired to WorkspaceSession over async AppServices.
 */
export function App({ services }: { readonly services: AppServices }) {
  const { state, session } = useWorkspaceSession(services);
  const { needRefresh, applyUpdate, dismissUpdate } = usePWAUpdate();
  const [announcement, setAnnouncement] = useState('');

  const currentTheme: ThemeMode = state.bootstrap?.settings.theme ?? 'system';
  const currentLocale: Locale = state.bootstrap?.settings.locale ?? 'en';

  useThemeAndLocaleEffect(currentTheme, currentLocale);

  const announcementId = state.announcement?.id ?? null;
  const announcementFeedback = state.announcement?.feedback ?? null;
  useEffect(() => {
    if (announcementId === null || announcementFeedback === null) return;
    const text = formatFeedback(currentLocale, announcementFeedback);
    if (!text) return;
    setAnnouncement('');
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

  if (!state.bootstrap || !state.schedulePresets) {
    return null;
  }

  return (
    <I18nProvider locale={currentLocale}>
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
    </I18nProvider>
  );
}

export default App;
