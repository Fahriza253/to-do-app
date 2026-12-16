// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_IMPORT_FILE_BYTES } from '../../src/application/index.ts';
import { BrowserFileGateway } from '../../src/infrastructure/web/browser-file-gateway.ts';

describe('infrastructure/web/BrowserFileGateway', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('saveTextFile triggers download and returns saved, and returns write_error if Blob/URL fails', async () => {
    const gateway = new BrowserFileGateway();
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-url');
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    const okResult = await gateway.saveTextFile(
      'backup.json',
      '{"ok":true}',
      'application/json',
    );
    expect(okResult).toEqual({ status: 'saved' });
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-url');

    createObjectUrlSpy.mockImplementationOnce(() => {
      throw new Error('Quota exceeded');
    });
    const errResult = await gateway.saveTextFile(
      'backup.json',
      '{"ok":true}',
      'application/json',
    );
    expect(errResult).toEqual({ status: 'write_error' });
  });

  it('pickTextFile returns picked content for valid small files and rejects files exceeding MAX_IMPORT_FILE_BYTES', async () => {
    const gateway = new BrowserFileGateway();
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      queueMicrotask(() => {
        const smallFile = new File(['{"schemaVersion":1}'], 'backup.json', {
          type: 'application/json',
        });
        Object.defineProperty(this, 'files', {
          configurable: true,
          value: [smallFile],
        });
        this.onchange?.(new Event('change'));
      });
    });

    const pickedPromise = gateway.pickTextFile('.json');
    await vi.runAllTimersAsync();
    const picked = await pickedPromise;
    expect(picked).toEqual({ status: 'picked', content: '{"schemaVersion":1}' });
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(0);

    // Oversized file must fail before reading
    const readAsTextSpy = vi.spyOn(FileReader.prototype, 'readAsText');
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      queueMicrotask(() => {
        const bigFile = new File(['x'], 'huge.json', { type: 'application/json' });
        Object.defineProperty(bigFile, 'size', { value: MAX_IMPORT_FILE_BYTES + 1 });
        Object.defineProperty(this, 'files', {
          configurable: true,
          value: [bigFile],
        });
        this.onchange?.(new Event('change'));
      });
    });

    const tooLarge = await gateway.pickTextFile('.json');
    expect(tooLarge).toEqual({
      status: 'file_too_large',
      maxBytes: MAX_IMPORT_FILE_BYTES,
    });
    expect(readAsTextSpy).not.toHaveBeenCalled();
  });

  it('pickTextFile returns read_error when FileReader fails', async () => {
    const gateway = new BrowserFileGateway();
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (
      this: FileReader,
    ) {
      queueMicrotask(() => {
        this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>);
      });
    });
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      queueMicrotask(() => {
        const file = new File(['{}'], 'broken.json', { type: 'application/json' });
        Object.defineProperty(this, 'files', {
          configurable: true,
          value: [file],
        });
        this.onchange?.(new Event('change'));
      });
    });

    const res = await gateway.pickTextFile('.json');
    expect(res).toEqual({ status: 'read_error' });
  });

  it('pickTextFile returns cancelled on oncancel or via window focus fallback without racing delayed onchange', async () => {
    const gateway = new BrowserFileGateway();

    // 1. Native oncancel
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      queueMicrotask(() => {
        this.oncancel?.(new Event('cancel'));
      });
    });
    expect(await gateway.pickTextFile('.json')).toEqual({ status: 'cancelled' });

    // 2. Focus returns and no onchange ever fires -> settles cancelled after delay
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {
      queueMicrotask(() => {
        window.dispatchEvent(new Event('focus'));
      });
    });
    const focusCancelPromise = gateway.pickTextFile('.json');
    await vi.runAllTimersAsync();
    expect(await focusCancelPromise).toEqual({ status: 'cancelled' });
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(0);

    // 3. Focus returns slightly BEFORE onchange fires -> onchange must still win
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      window.dispatchEvent(new Event('focus'));
      setTimeout(() => {
        const file = new File(['{"ok":1}'], 'late.json', { type: 'application/json' });
        Object.defineProperty(this, 'files', {
          configurable: true,
          value: [file],
        });
        this.onchange?.(new Event('change'));
      }, 50);
    });
    const racePromise = gateway.pickTextFile('.json');
    await vi.runAllTimersAsync();
    expect(await racePromise).toEqual({ status: 'picked', content: '{"ok":1}' });
  });
});
