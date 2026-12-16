import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT_PATH = path.resolve(process.cwd(), 'scripts/check-boundaries.mjs');

const tempDirs: string[] = [];

function createTempRepo(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boundaries-test-'));
  tempDirs.push(dir);
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(dir, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return dir;
}

function runBoundaryCheck(rootDir: string): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [SCRIPT_PATH, '--root', rootDir], {
    encoding: 'utf8',
  });
  return {
    status: res.status,
    stdout: res.stdout,
    stderr: res.stderr,
  };
}

describe('scripts/check-boundaries.mjs', () => {
  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when any domain file references JS runtime or browser globals, while ignoring comments and identifiers like dueDate', () => {
    const cleanRoot = createTempRepo({
      'src/domain/calendar.ts': `// Zero dependency on JS Date or Intl APIs.\nexport interface Item { readonly dueDate: string | null; }\nexport const note = 'window document fetch Date Intl';\n`,
    });
    expect(runBoundaryCheck(cleanRoot).status).toBe(0);

    const globals = [
      'Intl.DateTimeFormat',
      'new Date()',
      'window.location',
      'document.body',
      'localStorage.getItem("x")',
      'indexedDB.open("db")',
      'navigator.userAgent',
      'new BroadcastChannel("c")',
      'crypto.randomUUID()',
      'fetch("/x")',
      'setTimeout(() => {}, 1)',
      'setInterval(() => {}, 1)',
    ];

    for (const usage of globals) {
      const dirtyRoot = createTempRepo({
        'src/domain/bad.ts': `export function bad() { return ${usage}; }\n`,
      });
      const result = runBoundaryCheck(dirtyRoot);
      expect(result.status, `Expected failure for global usage: ${usage}`).toBe(1);
    }
  });

  it('fails when App.tsx or ui/** imports runtime functions or non-scalar values from domain, while allowing type imports and MAX_* scalar constants', () => {
    const cleanRoot = createTempRepo({
      'src/App.tsx': `import type { Locale } from './domain/index.ts';\nimport { MAX_TITLE_LENGTH } from './domain/index.ts';\nexport const n = MAX_TITLE_LENGTH;\nexport type L = Locale;\n`,
      'src/ui/Panel.tsx': `import { MAX_NOTE_LENGTH, type Task } from '../domain/index.ts';\nexport const m = MAX_NOTE_LENGTH;\nexport type T = Task;\n`,
    });
    expect(runBoundaryCheck(cleanRoot).status).toBe(0);

    const badApp = createTempRepo({
      'src/App.tsx': `import { isTaskOverdue } from './domain/index.ts';\nexport const fn = isTaskOverdue;\n`,
    });
    expect(runBoundaryCheck(badApp).status).toBe(1);

    const badUiMixed = createTempRepo({
      'src/ui/Panel.tsx': `import { MAX_TITLE_LENGTH, type Task, getLocalDateTimeParts } from '../domain/index.ts';\nexport { MAX_TITLE_LENGTH, getLocalDateTimeParts };\nexport type T = Task;\n`,
    });
    expect(runBoundaryCheck(badUiMixed).status).toBe(1);

    const badUiObject = createTempRepo({
      'src/ui/Panel.tsx': `import { UTC_PROJECTOR } from '../domain/index.ts';\nexport const p = UTC_PROJECTOR;\n`,
    });
    expect(runBoundaryCheck(badUiObject).status).toBe(1);

    const badUiNamespace = createTempRepo({
      'src/ui/Panel.tsx': `import * as domain from '../domain/index.ts';\nexport const d = domain;\n`,
    });
    expect(runBoundaryCheck(badUiNamespace).status).toBe(1);
  });

  it('fails when App.tsx uses explicit any or imports infrastructure', () => {
    const badAnyApp = createTempRepo({
      'src/App.tsx': `export function App(props: any) { return props; }\n`,
    });
    expect(runBoundaryCheck(badAnyApp).status).toBe(1);

    const badAnyAfterRegex = createTempRepo({
      'src/App.tsx': `const re = /[']/;\nexport function App(props: any) { return [re, props]; }\n`,
    });
    expect(runBoundaryCheck(badAnyAfterRegex).status).toBe(1);

    const badInfraApp = createTempRepo({
      'src/App.tsx': `import { SystemClock } from './infrastructure/index.ts';\nexport const c = SystemClock;\n`,
    });
    expect(runBoundaryCheck(badInfraApp).status).toBe(1);
  });
});
