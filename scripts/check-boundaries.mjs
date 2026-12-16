import fs from 'node:fs';
import path from 'node:path';

const rootArgIndex = process.argv.indexOf('--root');
const ROOT =
  rootArgIndex !== -1 && process.argv[rootArgIndex + 1]
    ? path.resolve(process.argv[rootArgIndex + 1])
    : process.cwd();
const SRC = path.join(ROOT, 'src');

const RULES = [
  {
    layer: 'domain',
    dir: path.join(SRC, 'domain'),
    forbidden: new Set(['application', 'infrastructure', 'ui', 'react', 'vite']),
  },
  {
    layer: 'application',
    dir: path.join(SRC, 'application'),
    forbidden: new Set(['infrastructure', 'ui', 'react', 'vite']),
  },
  {
    layer: 'infrastructure',
    dir: path.join(SRC, 'infrastructure'),
    forbidden: new Set(['ui', 'react']),
  },
  {
    layer: 'ui',
    dir: path.join(SRC, 'ui'),
    forbidden: new Set(['infrastructure']),
  },
];

const DOMAIN_FORBIDDEN_GLOBALS = [
  'Intl',
  'Date',
  'window',
  'document',
  'localStorage',
  'indexedDB',
  'navigator',
  'BroadcastChannel',
  'crypto',
  'fetch',
  'setTimeout',
  'setInterval',
];

const DOMAIN_GLOBAL_REGEX = new RegExp(
  `(?:(?<![.\\w$])|\\bglobalThis\\s*\\.\\s*)(${DOMAIN_FORBIDDEN_GLOBALS.join('|')})\\b`,
  'g',
);

const ALLOWED_DOMAIN_SCALAR_CONSTANTS = new Set([
  'MAX_CONTAINER_NAME_LENGTH',
  'MAX_TITLE_LENGTH',
  'MAX_NOTE_LENGTH',
  'CURRENT_SCHEMA_VERSION',
  'TRASH_RETENTION_DAYS',
  'POSITION_STEP',
  'MIN_POSITION_GAP',
]);

const EXPLICIT_ANY_REGEX = /\b:\s*any\b|\bas\s+any\b|<any>|Array<any>/;

function walkTsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkTsFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Strips // and /* comments while preserving string literals (for import parsing).
 */
function stripComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < n) {
        const c = source[i];
        out += c;
        if (c === '\\' && i + 1 < n) {
          out += source[i + 1];
          i += 2;
          continue;
        }
        if (c === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

/**
 * Strips comments, string/template text (preserving ${...} template expressions),
 * and regex literals so identifier & explicit-`any` checks ignore comments, strings, and regexes.
 */
function stripCommentsAndStrings(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  const templateBraceStack = [];
  let lastNonWs = '';

  function isRegexStart() {
    if (lastNonWs === '') return true;
    if ('(=[,;:!&|?{}~^+-*%<>'.includes(lastNonWs)) return true;
    return false;
  }

  function consumeTemplateSegment() {
    out += ' ';
    i += 1;
    while (i < n) {
      const c = source[i];
      if (c === '\\' && i + 1 < n) {
        i += 2;
        continue;
      }
      if (c === '$' && source[i + 1] === '{') {
        out += ' ';
        i += 2;
        templateBraceStack.push(1);
        lastNonWs = '{';
        return;
      }
      if (c === '\n') out += '\n';
      if (c === '`') {
        i += 1;
        lastNonWs = '`';
        return;
      }
      i += 1;
    }
  }

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '/' && isRegexStart()) {
      out += ' ';
      i += 1;
      let inClass = false;
      while (i < n) {
        const c = source[i];
        if (c === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) {
          i += 1;
          while (i < n && /[a-z]/i.test(source[i])) i += 1;
          break;
        } else if (c === '\n') {
          break;
        }
        i += 1;
      }
      lastNonWs = '/';
      continue;
    }
    if (ch === '\'' || ch === '"') {
      const quote = ch;
      out += ' ';
      i += 1;
      while (i < n) {
        const c = source[i];
        if (c === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        if (c === '\n') out += '\n';
        if (c === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      lastNonWs = quote;
      continue;
    }
    if (ch === '`') {
      consumeTemplateSegment();
      continue;
    }

    if (templateBraceStack.length > 0) {
      if (ch === '{') {
        templateBraceStack[templateBraceStack.length - 1] += 1;
      } else if (ch === '}') {
        templateBraceStack[templateBraceStack.length - 1] -= 1;
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          consumeTemplateSegment();
          continue;
        }
      }
    }

    out += ch;
    if (!/\s/.test(ch)) {
      lastNonWs = ch;
    }
    i += 1;
  }
  return out;
}

function parseImportAndExportStatements(contentNoComments) {
  const statements = [];

  const fromRegex = /(?:^|[;\n}])\s*(import|export)\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/gm;
  let match;
  while ((match = fromRegex.exec(contentNoComments)) !== null) {
    statements.push({
      kind: match[1],
      clause: match[2].trim(),
      specifier: match[3],
    });
  }

  const sideEffectRegex = /(?:^|[;\n}])\s*import\s+['"]([^'"]+)['"]/gm;
  while ((match = sideEffectRegex.exec(contentNoComments)) !== null) {
    statements.push({
      kind: 'import',
      clause: '',
      specifier: match[1],
    });
  }

  const dynamicRegex = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((match = dynamicRegex.exec(contentNoComments)) !== null) {
    statements.push({
      kind: 'dynamic-import',
      clause: '',
      specifier: match[1],
    });
  }

  return statements;
}

function getDisallowedUiDomainValues(clause) {
  if (!clause) return ['<side-effect-or-dynamic-import>'];
  if (/^type(?:\s|\{)/.test(clause)) return [];

  const namedMatch = /^\{([\s\S]*)\}$/.exec(clause);
  if (!namedMatch) {
    return [clause];
  }

  const disallowed = [];
  const items = namedMatch[1].split(',');
  for (const rawItem of items) {
    const item = rawItem.trim();
    if (!item) continue;
    if (/^type\s+/.test(item)) continue;
    const exportedName = item.split(/\s+as\s+/)[0]?.trim() ?? '';
    if (!ALLOWED_DOMAIN_SCALAR_CONSTANTS.has(exportedName)) {
      disallowed.push(exportedName || item);
    }
  }
  return disallowed;
}

function resolveLayer(fromFile, specifier) {
  if (specifier.startsWith('@/src/')) {
    const rest = specifier.slice('@/src/'.length);
    return rest.split('/')[0] ?? null;
  }
  if (specifier.startsWith('.')) {
    const resolved = path.resolve(path.dirname(fromFile), specifier);
    const rel = path.relative(SRC, resolved);
    if (rel.startsWith('..')) return null;
    return rel.split(path.sep)[0] ?? null;
  }
  if (specifier.startsWith('react')) return 'react';
  if (specifier.startsWith('vite')) return 'vite';
  return specifier;
}

const errors = [];

function checkFile(layer, forbidden, file) {
  const content = fs.readFileSync(file, 'utf8');
  const relFile = path.relative(ROOT, file);
  const codeOnly = stripCommentsAndStrings(content);
  const noComments = stripComments(content);

  // TC-01: forbid explicit `any`
  if (EXPLICIT_ANY_REGEX.test(codeOnly)) {
    errors.push(`[TC-01] Forbidden 'any' type detected in ${relFile}`);
  }

  // Domain purity: forbid JS runtime and browser globals in src/domain/**
  if (layer === 'domain') {
    const matches = Array.from(codeOnly.matchAll(DOMAIN_GLOBAL_REGEX), (m) => m[1]);
    if (matches.length > 0) {
      const unique = Array.from(new Set(matches));
      errors.push(
        `[Portability] Forbidden JS runtime/browser global(s) (${unique.join(', ')}) referenced in ${relFile}`,
      );
    }
  }

  const statements = parseImportAndExportStatements(noComments);
  for (const stmt of statements) {
    const spec = stmt.specifier;
    const targetLayer = resolveLayer(file, spec);

    if (layer === 'domain' && !spec.startsWith('.')) {
      errors.push(`[TC-05/10.2] Domain file ${relFile} cannot import external module "${spec}"`);
    } else if (targetLayer && forbidden.has(targetLayer)) {
      errors.push(
        `[10.2] Layer violation in ${relFile}: "${layer}" must not import "${targetLayer}" (${spec})`,
      );
    }

    if ((layer === 'ui' || layer === 'app') && targetLayer === 'domain') {
      if (stmt.kind === 'dynamic-import') {
        errors.push(
          `[Portability] ${relFile} must not dynamically import domain module (${spec})`,
        );
      } else {
        const disallowed = getDisallowedUiDomainValues(stmt.clause);
        if (disallowed.length > 0) {
          errors.push(
            `[Portability] ${relFile} must not import runtime values from domain (${disallowed.join(', ')}). Only 'import type' and scalar MAX_*/domain constants are allowed.`,
          );
        }
      }
    }
  }
}

for (const rule of RULES) {
  for (const file of walkTsFiles(rule.dir)) {
    checkFile(rule.layer, rule.forbidden, file);
  }
}

// Check App.tsx, composition-root.ts, main.tsx, and tests/
const appFile = path.join(SRC, 'App.tsx');
if (fs.existsSync(appFile)) {
  checkFile('app', new Set(['infrastructure']), appFile);
}

for (const rootEntry of [path.join(SRC, 'composition-root.ts'), path.join(SRC, 'main.tsx')]) {
  if (fs.existsSync(rootEntry)) {
    const codeOnly = stripCommentsAndStrings(fs.readFileSync(rootEntry, 'utf8'));
    if (EXPLICIT_ANY_REGEX.test(codeOnly)) {
      errors.push(`[TC-01] Forbidden 'any' type detected in ${path.relative(ROOT, rootEntry)}`);
    }
  }
}

for (const file of walkTsFiles(path.join(ROOT, 'tests'))) {
  const codeOnly = stripCommentsAndStrings(fs.readFileSync(file, 'utf8'));
  const relFile = path.relative(ROOT, file);
  if (EXPLICIT_ANY_REGEX.test(codeOnly)) {
    errors.push(`[TC-01] Forbidden 'any' type detected in ${relFile}`);
  }
}

if (errors.length > 0) {
  console.error('Architecture & TC-01 boundary check failed:\n' + errors.join('\n'));
  process.exit(1);
}

console.log('Architecture & TC-01 boundary check passed.');
