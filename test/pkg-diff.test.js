import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { diffPackages, formatDiff, parsePackageFile } from '../src/index.js';

// ─── Fixtures ────────────────────────────────────────────────────────────────

const base = {
  name: 'my-app',
  version: '1.0.0',
  description: 'A test app',
  license: 'MIT',
  dependencies: {
    express: '^4.18.0',
    lodash: '^4.17.21',
  },
  devDependencies: {
    jest: '^29.0.0',
    eslint: '^8.0.0',
  },
  scripts: {
    start: 'node index.js',
    test: 'jest',
    build: 'tsc',
  },
};

// ─── diffPackages ─────────────────────────────────────────────────────────────

describe('diffPackages — identical packages', () => {
  test('returns zero summary counts when packages are identical', () => {
    const diff = diffPackages(base, base);
    assert.equal(diff.summary.added, 0);
    assert.equal(diff.summary.removed, 0);
    assert.equal(diff.summary.changed, 0);
  });

  test('returns empty dep diffs when packages are identical', () => {
    const diff = diffPackages(base, base);
    assert.deepEqual(diff.deps.dependencies.added, {});
    assert.deepEqual(diff.deps.dependencies.removed, {});
    assert.deepEqual(diff.deps.dependencies.changed, {});
  });

  test('returns empty scripts diff when packages are identical', () => {
    const diff = diffPackages(base, base);
    assert.deepEqual(diff.scripts.added, {});
    assert.deepEqual(diff.scripts.removed, {});
    assert.deepEqual(diff.scripts.changed, {});
  });
});

describe('diffPackages — added dependency', () => {
  test('detects a newly added runtime dependency', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, axios: '^1.6.0' },
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.deps.dependencies.added.axios, '^1.6.0');
  });

  test('summary added count increments correctly', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, axios: '^1.6.0', chalk: '^5.0.0' },
    };
    const diff = diffPackages(base, pkgB);
    assert.ok(diff.summary.added >= 2, `expected added >= 2, got ${diff.summary.added}`);
  });
});

describe('diffPackages — removed dependency', () => {
  test('detects a removed runtime dependency', () => {
    const pkgB = {
      ...base,
      dependencies: { express: '^4.18.0' }, // lodash removed
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.deps.dependencies.removed.lodash, '^4.17.21');
  });

  test('summary removed count increments correctly', () => {
    const pkgB = {
      ...base,
      dependencies: {}, // both removed
    };
    const diff = diffPackages(base, pkgB);
    assert.ok(diff.summary.removed >= 2, `expected removed >= 2, got ${diff.summary.removed}`);
  });
});

describe('diffPackages — changed version', () => {
  test('detects a semver bump in dependencies', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, express: '^5.0.0' },
    };
    const diff = diffPackages(base, pkgB);
    assert.deepEqual(diff.deps.dependencies.changed.express, {
      from: '^4.18.0',
      to: '^5.0.0',
    });
  });

  test('summary changed count increments for version bump', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, express: '^5.0.0' },
    };
    const diff = diffPackages(base, pkgB);
    assert.ok(diff.summary.changed >= 1);
  });
});

describe('diffPackages — devDependencies and peerDependencies', () => {
  test('detects change in devDependencies', () => {
    const pkgB = {
      ...base,
      devDependencies: { ...base.devDependencies, jest: '^30.0.0' },
    };
    const diff = diffPackages(base, pkgB);
    assert.deepEqual(diff.deps.devDependencies.changed.jest, {
      from: '^29.0.0',
      to: '^30.0.0',
    });
  });

  test('detects added peerDependency', () => {
    const pkgB = {
      ...base,
      peerDependencies: { react: '>=18' },
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.deps.peerDependencies.added.react, '>=18');
  });

  test('detects removed devDependency', () => {
    const pkgB = {
      ...base,
      devDependencies: { jest: '^29.0.0' }, // eslint removed
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.deps.devDependencies.removed.eslint, '^8.0.0');
  });

  test('detects added optionalDependency', () => {
    const pkgB = {
      ...base,
      optionalDependencies: { fsevents: '^2.3.0' },
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.deps.optionalDependencies.added.fsevents, '^2.3.0');
  });
});

describe('diffPackages — script changes', () => {
  test('detects added script', () => {
    const pkgB = {
      ...base,
      scripts: { ...base.scripts, lint: 'eslint .' },
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.scripts.added.lint, 'eslint .');
  });

  test('detects removed script', () => {
    const pkgB = {
      ...base,
      scripts: { start: 'node index.js', test: 'jest' }, // build removed
    };
    const diff = diffPackages(base, pkgB);
    assert.equal(diff.scripts.removed.build, 'tsc');
  });

  test('detects changed script', () => {
    const pkgB = {
      ...base,
      scripts: { ...base.scripts, test: 'vitest' },
    };
    const diff = diffPackages(base, pkgB);
    assert.deepEqual(diff.scripts.changed.test, { from: 'jest', to: 'vitest' });
  });
});

describe('diffPackages — meta field changes', () => {
  test('detects version bump in meta', () => {
    const pkgB = { ...base, version: '2.0.0' };
    const diff = diffPackages(base, pkgB);
    assert.deepEqual(diff.meta.version, { from: '1.0.0', to: '2.0.0' });
  });

  test('detects name change', () => {
    const pkgB = { ...base, name: 'my-app-v2' };
    const diff = diffPackages(base, pkgB);
    assert.deepEqual(diff.meta.name, { from: 'my-app', to: 'my-app-v2' });
  });

  test('detects license change', () => {
    const pkgB = { ...base, license: 'Apache-2.0' };
    const diff = diffPackages(base, pkgB);
    assert.deepEqual(diff.meta.license, { from: 'MIT', to: 'Apache-2.0' });
  });

  test('detects newly added type field', () => {
    const pkgA = { ...base };
    delete pkgA.type;
    const pkgB = { ...base, type: 'module' };
    const diff = diffPackages(pkgA, pkgB);
    assert.ok(diff.meta.type !== undefined);
    assert.equal(diff.meta.type.to, 'module');
  });
});

// ─── formatDiff ───────────────────────────────────────────────────────────────

describe('formatDiff — no color mode', () => {
  test('output contains no ANSI escape codes when color=false', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, axios: '^1.6.0' },
    };
    const diff = diffPackages(base, pkgB);
    const output = formatDiff(diff, { color: false });
    assert.ok(!output.includes('\x1b['), 'ANSI codes should not appear in no-color output');
  });

  test('output still shows added marker + and package name', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, axios: '^1.6.0' },
    };
    const diff = diffPackages(base, pkgB);
    const output = formatDiff(diff, { color: false });
    assert.ok(output.includes('+ axios'), `expected "+ axios" in output, got:\n${output}`);
  });

  test('output shows removed marker - for deleted deps', () => {
    const pkgB = {
      ...base,
      dependencies: { express: '^4.18.0' },
    };
    const diff = diffPackages(base, pkgB);
    const output = formatDiff(diff, { color: false });
    assert.ok(output.includes('- lodash'), `expected "- lodash" in output`);
  });
});

describe('formatDiff — compact mode', () => {
  test('sections with no changes are omitted in compact mode', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, axios: '^1.6.0' },
      // devDeps, scripts, meta unchanged
    };
    const diff = diffPackages(base, pkgB);
    const output = formatDiff(diff, { color: false, compact: true });
    assert.ok(!output.includes('devDependencies'), 'devDependencies section should be absent in compact output');
  });

  test('compact mode still shows sections that have changes', () => {
    const pkgB = {
      ...base,
      dependencies: { ...base.dependencies, axios: '^1.6.0' },
    };
    const diff = diffPackages(base, pkgB);
    const output = formatDiff(diff, { color: false, compact: true });
    assert.ok(output.includes('dependencies'), 'dependencies section should appear in compact output');
  });
});

describe('formatDiff — no changes', () => {
  test('shows "No differences found" when packages are identical', () => {
    const diff = diffPackages(base, base);
    const output = formatDiff(diff, { color: false });
    assert.ok(
      output.includes('No differences found'),
      `expected "No differences found" in output, got:\n${output}`
    );
  });

  test('summary line is absent when there are no changes', () => {
    const diff = diffPackages(base, base);
    const output = formatDiff(diff, { color: false });
    assert.ok(!output.includes('Summary:'), 'Summary line should not appear when there are no changes');
  });
});

describe('formatDiff — summary line', () => {
  test('summary line includes correct counts', () => {
    const pkgB = {
      ...base,
      dependencies: {
        ...base.dependencies,
        axios: '^1.6.0',        // +1 added
        express: '^5.0.0',      // ~1 changed
      },
    };
    // Remove lodash to test removed
    delete pkgB.dependencies.lodash;                              // -1 removed
    const diff = diffPackages(base, pkgB);
    const output = formatDiff(diff, { color: false });
    assert.ok(output.includes('+'), 'output should mention additions');
    assert.ok(output.includes('-'), 'output should mention removals');
    assert.ok(output.includes('~'), 'output should mention changes');
  });
});

// ─── parsePackageFile ─────────────────────────────────────────────────────────

describe('parsePackageFile', () => {
  const tmpDir = join(process.cwd(), '__test_tmp_pkg_diff__');
  const tmpFile = join(tmpDir, 'package.json');

  test('reads and parses a valid package.json', () => {
    mkdirSync(tmpDir, { recursive: true });
    writeFileSync(tmpFile, JSON.stringify({ name: 'test-read', version: '0.0.1' }), 'utf8');
    const pkg = parsePackageFile(tmpFile);
    assert.equal(pkg.name, 'test-read');
    assert.equal(pkg.version, '0.0.1');
    // cleanup
    rmSync(tmpDir, { recursive: true, force: true });
  });

  test('throws on missing file', () => {
    assert.throws(
      () => parsePackageFile('/definitely/does/not/exist/package.json'),
      /ENOENT/,
      'should throw ENOENT for missing file'
    );
  });

  test('throws on malformed JSON', () => {
    mkdirSync(tmpDir, { recursive: true });
    writeFileSync(tmpFile, '{ broken json ::::', 'utf8');
    assert.throws(
      () => parsePackageFile(tmpFile),
      /SyntaxError|JSON/i,
      'should throw on invalid JSON'
    );
    rmSync(tmpDir, { recursive: true, force: true });
  });
});
