import { DownloadSimple, UploadSimple } from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import type { AppError, PickTextFileResult } from '../../application/index.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { ConfirmDialog, type ImportProblemItem } from './ConfirmDialog.tsx';
import { formatBackupProblem } from './format-backup-problem.ts';
import { ImportBackupDialog } from './ImportBackupDialog.tsx';

const MAX_VISIBLE_IMPORT_PROBLEMS = 20;

/**
 * Backup Export & Import settings section (C-16, FR-DAT-01 to FR-DAT-06).
 */
export function SettingsDataSection({
  onExportData,
  onPickImportFile,
  onImportData,
}: {
  readonly onExportData: () => Promise<void>;
  readonly onPickImportFile: () => Promise<PickTextFileResult>;
  readonly onImportData: (
    rawJson: string,
    mode: 'merge' | 'replace',
  ) => Promise<AppError | null>;
}) {
  const { t } = useI18n();
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);
  const [importErrorProblems, setImportErrorProblems] = useState<
    readonly ImportProblemItem[] | null
  >(null);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const backupBusyRef = useRef(false);

  const handleExport = async () => {
    if (backupBusyRef.current) return;
    backupBusyRef.current = true;
    setIsBackupBusy(true);
    try {
      await onExportData();
    } finally {
      backupBusyRef.current = false;
      setIsBackupBusy(false);
    }
  };

  const handleStartImport = async () => {
    if (backupBusyRef.current) return;
    backupBusyRef.current = true;
    setIsBackupBusy(true);
    try {
      const picked = await onPickImportFile();
      if (picked.status === 'cancelled') return;
      if (picked.status === 'file_too_large') {
        const maxMb = Math.max(1, Math.round(picked.maxBytes / (1024 * 1024)));
        setImportErrorProblems([
          {
            id: 'file-too-large',
            text: t('errors.IMPORT_FILE_TOO_LARGE', { maxMb }),
          },
        ]);
        return;
      }
      if (picked.status === 'read_error') {
        setImportErrorProblems([
          { id: 'read-error', text: t('errors.IMPORT_READ_FAILED') },
        ]);
        return;
      }
      setPendingImportJson(picked.content);
    } finally {
      backupBusyRef.current = false;
      setIsBackupBusy(false);
    }
  };

  const handleConfirmImport = async (mode: 'merge' | 'replace') => {
    if (backupBusyRef.current) return;
    const raw = pendingImportJson;
    setPendingImportJson(null);
    if (raw === null) return;

    backupBusyRef.current = true;
    setIsBackupBusy(true);
    try {
      const err = await onImportData(raw, mode);
      if (!err) return;

      if (err.code === 'BACKUP_VALIDATION_FAILED') {
        const visible = err.problems
          .slice(0, MAX_VISIBLE_IMPORT_PROBLEMS)
          .map((problem, index) => ({
            id: `${index}-${problem.path}`,
            text: formatBackupProblem(problem, t),
          }));
        if (err.problems.length > MAX_VISIBLE_IMPORT_PROBLEMS) {
          visible.push({
            id: 'more-problems',
            text: t('settings.importErrorMoreProblems', {
              count: err.problems.length - MAX_VISIBLE_IMPORT_PROBLEMS,
            }),
          });
        }
        setImportErrorProblems(visible);
      } else if (err.code === 'INVALID_JSON') {
        setImportErrorProblems([{ id: 'invalid-json', text: t('errors.INVALID_JSON') }]);
      } else if (err.code === 'NEWER_SCHEMA_VERSION') {
        setImportErrorProblems([
          { id: 'newer-schema', text: t('errors.NEWER_SCHEMA_VERSION') },
        ]);
      } else {
        setImportErrorProblems([{ id: 'import-err', text: t('errors.IMPORT_FAILED') }]);
      }
    } finally {
      backupBusyRef.current = false;
      setIsBackupBusy(false);
    }
  };

  return (
    <>
      <section
        aria-labelledby="settings-data-heading"
        className="pt-[var(--space-5)] border-t border-[var(--color-border-soft)]"
      >
        <h2
          id="settings-data-heading"
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-title-md)' }}
        >
          {t('settings.dataSection')}
        </h2>
        <p
          className="mt-[var(--space-1)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-body)' }}
        >
          {t('settings.dataDescription')}
        </p>

        <div className="mt-[var(--space-3)] flex flex-wrap items-center gap-[var(--space-2)]">
          <button
            type="button"
            disabled={isBackupBusy}
            onClick={() => void handleExport()}
            className="touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ font: 'var(--text-button)' }}
          >
            <DownloadSimple size={20} weight="regular" aria-hidden="true" />
            <span>{t('settings.exportData')}</span>
          </button>

          <button
            type="button"
            disabled={isBackupBusy}
            onClick={() => void handleStartImport()}
            className="touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ font: 'var(--text-button)' }}
          >
            <UploadSimple size={20} weight="regular" aria-hidden="true" />
            <span>{t('settings.importData')}</span>
          </button>
        </div>

        <p
          className="mt-[var(--space-2)] text-[var(--color-text-tertiary)]"
          style={{ font: 'var(--text-caption)' }}
        >
          {t('settings.dataHint')}
        </p>
      </section>

      <ImportBackupDialog
        open={pendingImportJson !== null}
        onConfirm={(mode) => void handleConfirmImport(mode)}
        onCancel={() => setPendingImportJson(null)}
      />

      <ConfirmDialog
        open={importErrorProblems !== null}
        title={t('settings.importErrorTitle')}
        problems={importErrorProblems ?? undefined}
        footerText={t('settings.importErrorFooter')}
        singleActionLabel={t('app.close')}
        onCancel={() => setImportErrorProblems(null)}
      />
    </>
  );
}
