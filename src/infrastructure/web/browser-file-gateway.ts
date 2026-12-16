import {
  MAX_IMPORT_FILE_BYTES,
  type FileGateway,
  type PickTextFileResult,
  type SaveTextFileResult,
} from '../../application/index.ts';

const FOCUS_CANCEL_GRACE_MS = 300;

/**
 * Browser FileGateway adapter using Blob download and hidden file input.
 * Ref: PRODUCT.md Section 10.3, FR-DAT-01, FR-DAT-02, ADR-025.
 */
export class BrowserFileGateway implements FileGateway {
  async saveTextFile(
    filename: string,
    content: string,
    mimeType: string,
  ): Promise<SaveTextFileResult> {
    let url: string | null = null;
    let link: HTMLAnchorElement | null = null;
    try {
      const blob = new Blob([content], { type: mimeType });
      url = URL.createObjectURL(blob);
      link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      link = null;
      const createdUrl = url;
      setTimeout(() => URL.revokeObjectURL(createdUrl), 1000);
      return { status: 'saved' };
    } catch {
      if (link && link.parentNode) {
        link.parentNode.removeChild(link);
      }
      if (url !== null) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore cleanup errors.
        }
      }
      return { status: 'write_error' };
    }
  }

  pickTextFile(accept: string): Promise<PickTextFileResult> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';

      let settled = false;
      let cancelTimer: ReturnType<typeof setTimeout> | null = null;

      const handleWindowFocus = () => {
        if (settled || cancelTimer !== null) return;
        cancelTimer = setTimeout(() => {
          settle({ status: 'cancelled' });
        }, FOCUS_CANCEL_GRACE_MS);
      };

      const cleanup = () => {
        window.removeEventListener('focus', handleWindowFocus);
        if (cancelTimer !== null) {
          clearTimeout(cancelTimer);
          cancelTimer = null;
        }
        input.onchange = null;
        input.oncancel = null;
        if (input.parentNode) {
          input.parentNode.removeChild(input);
        }
      };

      const settle = (result: PickTextFileResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      input.onchange = () => {
        if (settled) return;
        const file = input.files?.[0];
        if (!file) {
          settle({ status: 'cancelled' });
          return;
        }
        if (file.size > MAX_IMPORT_FILE_BYTES) {
          settle({ status: 'file_too_large', maxBytes: MAX_IMPORT_FILE_BYTES });
          return;
        }

        // Clean up dialog input & timers while reading, then resolve after FileReader completes.
        settled = true;
        cleanup();
        try {
          const reader = new FileReader();
          reader.onload = () => {
            resolve(
              typeof reader.result === 'string'
                ? { status: 'picked', content: reader.result }
                : { status: 'read_error' },
            );
          };
          reader.onerror = () => resolve({ status: 'read_error' });
          reader.readAsText(file);
        } catch {
          resolve({ status: 'read_error' });
        }
      };

      input.oncancel = () => {
        settle({ status: 'cancelled' });
      };

      try {
        document.body.appendChild(input);
        window.addEventListener('focus', handleWindowFocus, { once: true });
        input.click();
      } catch {
        settle({ status: 'read_error' });
      }
    });
  }
}
