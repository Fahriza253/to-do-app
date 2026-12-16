/**
 * File import/export gateway port with explicit status results.
 * Ref: PRODUCT.md Section 10.3, FR-DAT-01, FR-DAT-02, ADR-025.
 */

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;

export type SaveTextFileResult =
  | { readonly status: 'saved' }
  | { readonly status: 'cancelled' }
  | { readonly status: 'write_error' };

export type PickTextFileResult =
  | { readonly status: 'picked'; readonly content: string }
  | { readonly status: 'cancelled' }
  | { readonly status: 'file_too_large'; readonly maxBytes: number }
  | { readonly status: 'read_error' };

export interface FileGateway {
  saveTextFile(
    filename: string,
    content: string,
    mimeType: string,
  ): Promise<SaveTextFileResult>;
  pickTextFile(accept: string): Promise<PickTextFileResult>;
}
