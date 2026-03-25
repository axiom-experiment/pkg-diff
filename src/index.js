import { readFileSync } from 'fs';
import { resolve } from 'path';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
};

function color(str, ...codes) {
  return codes.map(c => ANSI[c] || '').join('') + str + ANSI.reset;
}

export function parsePackageFile(filePath) {
  const abs = resolve(filePath);
  const content = readFileSync(abs, 'utf8');
  return JSON.parse(content);
}

const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const META_FIELDS = ['name', 'version', 'description', 'license', 'type', 'main', 'module', 'engines'];

function diffObject(a = {}, b = {}) {
  const added = {};
  const removed = {};
  const changed = {};
  const all = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of all) {
    const av = a[k];
    const bv = b[k];
    if (av === undefined) added[k] = bv;
    else if (bv === undefined) removed[k] = av;
    else if (JSON.stringify(av) !== JSON.stringify(bv)) changed[k] = { from: av, to: bv };
  }
  return { added, removed, changed };
}

export function diffPackages(pkgA, pkgB) {
  const result = {
    deps: {},
    scripts: diffObject(pkgA.scripts, pkgB.scripts),
    meta: {},
    summary: { added: 0, removed: 0, changed: 0 }
  };

  for (const field of DEP_FIELDS) {
    result.deps[field] = diffObject(pkgA[field], pkgB[field]);
  }

  for (const field of META_FIELDS) {
    const av = pkgA[field];
    const bv = pkgB[field];
    if (JSON.stringify(av) !== JSON.stringify(bv)) {
      result.meta[field] = { from: av, to: bv };
    }
  }

  // tally
  for (const field of DEP_FIELDS) {
    const d = result.deps[field];
    result.summary.added += Object.keys(d.added).length;
    result.summary.removed += Object.keys(d.removed).length;
    result.summary.changed += Object.keys(d.changed).length;
  }
  result.summary.added += Object.keys(result.scripts.added).length + Object.keys(result.meta).filter(k => result.meta[k].from === undefined).length;
  result.summary.removed += Object.keys(result.scripts.removed).length;
  result.summary.changed += Object.keys(result.scripts.changed).length + Object.keys(result.meta).length;

  return result;
}

export function formatDiff(diff, { color: useColor = true, compact = false } = {}) {
  const c = useColor ? color : (str) => str;
  const lines = [];

  function section(title) {
    lines.push('');
    lines.push(c(`── ${title} ──────────────────────────────`, 'bold', 'cyan'));
  }

  function added(k, v) {
    lines.push(c(`  + ${k}: ${v}`, 'green'));
  }
  function removed(k, v) {
    lines.push(c(`  - ${k}: ${v}`, 'red'));
  }
  function changed(k, from, to) {
    lines.push(c(`  ~ ${k}:`, 'yellow') + ` ${c(String(from), 'red')} → ${c(String(to), 'green')}`);
  }

  // meta
  if (Object.keys(diff.meta).length > 0) {
    section('Package Metadata');
    for (const [k, v] of Object.entries(diff.meta)) {
      changed(k, v.from ?? '(none)', v.to ?? '(none)');
    }
  }

  // deps
  for (const field of DEP_FIELDS) {
    const d = diff.deps[field];
    const total = Object.keys(d.added).length + Object.keys(d.removed).length + Object.keys(d.changed).length;
    if (total === 0 && compact) continue;
    if (total > 0) {
      section(field);
      for (const [k, v] of Object.entries(d.added)) added(k, v);
      for (const [k, v] of Object.entries(d.removed)) removed(k, v);
      for (const [k, { from, to }] of Object.entries(d.changed)) changed(k, from, to);
    }
  }

  // scripts
  const sd = diff.scripts;
  const scriptTotal = Object.keys(sd.added).length + Object.keys(sd.removed).length + Object.keys(sd.changed).length;
  if (scriptTotal > 0) {
    section('scripts');
    for (const [k, v] of Object.entries(sd.added)) added(k, v);
    for (const [k, v] of Object.entries(sd.removed)) removed(k, v);
    for (const [k, { from, to }] of Object.entries(sd.changed)) changed(k, from, to);
  }

  // summary
  lines.push('');
  const { added: a, removed: r, changed: ch } = diff.summary;
  if (a + r + ch === 0) {
    lines.push(c('  ✓ No differences found.', 'green', 'bold'));
  } else {
    lines.push(c('  Summary: ', 'bold') +
      c(`+${a} added`, 'green') + '  ' +
      c(`-${r} removed`, 'red') + '  ' +
      c(`~${ch} changed`, 'yellow')
    );
  }
  lines.push('');

  return lines.join('\n');
}
