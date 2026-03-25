#!/usr/bin/env node
import { parsePackageFile, diffPackages, formatDiff } from '../src/index.js';
import { existsSync } from 'fs';
import { resolve } from 'path';

const args = process.argv.slice(2);
const flags = args.filter(a => a.startsWith('--'));
const positional = args.filter(a => !a.startsWith('--'));

if (flags.includes('--help') || flags.includes('-h') || positional.length === 0) {
  console.log(`
pkg-diff — compare two package.json files

Usage:
  pkg-diff <file-a> <file-b> [options]
  pkg-diff package.json ../other-project/package.json
  pkg-diff v1/package.json v2/package.json --no-color

Options:
  --no-color    Disable ANSI color output
  --compact     Only show sections with changes
  --json        Output raw diff as JSON
  --help        Show this help message

Examples:
  pkg-diff package.json backup/package.json
  pkg-diff . ../sibling-project --compact
`);
  process.exit(0);
}

function resolvePackageJson(arg) {
  let p = resolve(arg);
  // If arg is a directory, look for package.json inside
  if (existsSync(p) && !p.endsWith('.json')) {
    p = resolve(p, 'package.json');
  }
  if (!existsSync(p)) {
    console.error(`Error: File not found: ${p}`);
    process.exit(1);
  }
  return p;
}

const fileA = resolvePackageJson(positional[0]);
const fileB = positional[1] ? resolvePackageJson(positional[1]) : resolve('package.json');

let pkgA, pkgB;
try {
  pkgA = parsePackageFile(fileA);
} catch (e) {
  console.error(`Error reading ${fileA}: ${e.message}`);
  process.exit(1);
}
try {
  pkgB = parsePackageFile(fileB);
} catch (e) {
  console.error(`Error reading ${fileB}: ${e.message}`);
  process.exit(1);
}

const useColor = !flags.includes('--no-color') && process.stdout.isTTY !== false;
const compact = flags.includes('--compact');
const asJson = flags.includes('--json');

const diff = diffPackages(pkgA, pkgB);

if (asJson) {
  console.log(JSON.stringify(diff, null, 2));
} else {
  console.log(`\n  ${fileA}`);
  console.log(`  ${fileB}\n`);
  console.log(formatDiff(diff, { color: useColor, compact }));
}

const totalChanges = diff.summary.added + diff.summary.removed + diff.summary.changed;
process.exit(totalChanges > 0 ? 1 : 0);
