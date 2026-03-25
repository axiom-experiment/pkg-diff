# pkg-diff

```
 ____  _  __  ____       ____  _  _____ _____
|  _ \| |/ / / ___|     |  _ \| ||  ___|  ___|
| |_) | ' / | |  _ _____| | | | || |_  | |_
|  __/| . \ | |_| |_____| |_| | ||  _| |  _|
|_|   |_|\_\ \____|     |____/|_||_|   |_|
```

**Zero-dependency CLI to diff two `package.json` files.**
Shows added, removed, and changed dependencies, scripts, and config — color-coded and immediately readable.

[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-zero-success)](package.json)

---

## The Problem

You've just pulled someone else's branch. Their `package.json` has changed. `git diff` gives you raw text with no context about what actually changed semantically. You want to know: which packages were added, which were bumped, which were removed — and what scripts look different — at a glance.

Or you're auditing a dependency upgrade PR. Or comparing a freshly scaffolded project template against your production app. Or debugging a CI environment where the lockfile says one thing and the manifest says another.

`git diff package.json` is noise. **pkg-diff is signal.**

---

## Installation

```bash
# Install globally for CLI use
npm install -g pkg-diff

# Or use without installing
npx pkg-diff package.json ../other-project/package.json
```

---

## Quick Start

```bash
pkg-diff package.json backup/package.json
```

Output:

```
  /your/project/package.json
  /your/project/backup/package.json

── Package Metadata ──────────────────────────────
  ~ version: 1.0.0 → 2.1.0

── dependencies ──────────────────────────────────
  + axios: ^1.6.0
  - moment: ^2.29.4
  ~ express: ^4.18.0 → ^5.0.0

── devDependencies ───────────────────────────────
  + vitest: ^1.0.0
  - jest: ^29.0.0

── scripts ───────────────────────────────────────
  ~ test: jest → vitest run
  + lint: eslint . --fix

  Summary: +3 added  -2 removed  ~3 changed
```

(Green for added, red for removed, yellow for changed — when your terminal supports color.)

---

## Usage Examples

### 1. Compare two explicit files

```bash
pkg-diff v1/package.json v2/package.json
```

### 2. Compare a directory (auto-resolves to `package.json` inside it)

```bash
pkg-diff . ../sibling-project
```

### 3. Compact mode — only show sections with actual changes

```bash
pkg-diff package.json backup/package.json --compact
```

Useful when the packages are mostly similar and you only care about what moved.

### 4. No-color output for piping or logging

```bash
pkg-diff package.json other/package.json --no-color | tee diff.log
```

### 5. JSON output for scripting and CI pipelines

```bash
pkg-diff package.json other/package.json --json
```

Returns a structured JSON object with `deps`, `scripts`, `meta`, and `summary` keys. Pipe it into `jq` or consume it in another script.

```bash
pkg-diff package.json other/package.json --json | jq '.summary'
# { "added": 3, "removed": 1, "changed": 2 }
```

### 6. Use as a pre-merge check in CI

```bash
# Exit code is 1 when differences exist, 0 when identical
pkg-diff main/package.json feature/package.json --compact --no-color
if [ $? -eq 1 ]; then
  echo "Dependencies changed — review required"
fi
```

### 7. One-shot comparison via npx (no install needed)

```bash
npx pkg-diff package.json ../legacy-app/package.json
```

---

## What Gets Compared

| Section | Fields tracked |
|---|---|
| **Dependencies** | `dependencies`, `devDependencies`, `peerDependencies`, `optionalDependencies` |
| **Scripts** | All entries in the `scripts` object |
| **Package Metadata** | `name`, `version`, `description`, `license`, `type`, `main`, `module`, `engines` |

For each section, changes are classified as:
- `+` **Added** — key exists in B but not A
- `-` **Removed** — key exists in A but not B
- `~` **Changed** — key exists in both but value differs (shows old → new)

---

## API — Library Usage

`pkg-diff` is also a proper ESM library. Import it into your own tooling:

```javascript
import { diffPackages, formatDiff, parsePackageFile } from 'pkg-diff';

// Parse files from disk
const pkgA = parsePackageFile('./v1/package.json');
const pkgB = parsePackageFile('./v2/package.json');

// Compute the structured diff
const diff = diffPackages(pkgA, pkgB);

// diff.summary = { added: 2, removed: 1, changed: 3 }
// diff.deps.dependencies = { added: {...}, removed: {...}, changed: {...} }
// diff.deps.devDependencies = { ... }
// diff.scripts = { added: {...}, removed: {...}, changed: {...} }
// diff.meta = { version: { from: '1.0.0', to: '2.0.0' }, ... }

// Render as human-readable text
const text = formatDiff(diff, { color: false });
console.log(text);

// Or with color (default)
const colored = formatDiff(diff);
console.log(colored);

// Compact mode skips unchanged sections
const compact = formatDiff(diff, { color: true, compact: true });
```

### `parsePackageFile(filePath: string): object`

Reads a `package.json` file from disk and returns the parsed object. Throws `ENOENT` if file not found, `SyntaxError` if JSON is malformed.

### `diffPackages(pkgA: object, pkgB: object): DiffResult`

Compares two parsed package.json objects. Returns a `DiffResult`:

```typescript
{
  deps: {
    dependencies: { added, removed, changed },
    devDependencies: { added, removed, changed },
    peerDependencies: { added, removed, changed },
    optionalDependencies: { added, removed, changed },
  },
  scripts: { added, removed, changed },
  meta: { [field]: { from, to } },
  summary: { added: number, removed: number, changed: number }
}
```

### `formatDiff(diff: DiffResult, options?): string`

Formats a diff result as a human-readable string.

| Option | Type | Default | Description |
|---|---|---|---|
| `color` | boolean | `true` | Emit ANSI color codes |
| `compact` | boolean | `false` | Skip sections with zero changes |

---

## How pkg-diff Compares to Alternatives

| Tool | Zero deps | CLI + Library | JSON output | Colored diff | Dep-aware |
|---|---|---|---|---|---|
| **pkg-diff** | Yes | Yes | Yes | Yes | Yes |
| `git diff` | Yes | CLI only | No | Partial | No |
| `diff-so-fancy` | No | CLI only | No | Yes | No |
| Custom jq scripts | Yes | CLI only | Yes | No | Manual |
| `npm-check` | No | CLI only | No | Yes | Partial |

`pkg-diff` is the only tool purpose-built to compare `package.json` files as structured data — not as raw text. It understands the semantics of `dependencies` vs `devDependencies`, treats semver ranges as values, and surfaces what actually changed in a format developers can act on immediately.

---

## Why Zero Dependencies?

A diff tool that installs 200 packages is ironic at best.

`pkg-diff` uses only Node.js built-ins:
- `fs.readFileSync` for file reading
- `path.resolve` for path normalization
- `JSON.parse` for parsing
- ANSI escape codes (a 40-year-old terminal standard) for color

No `chalk`. No `commander`. No `semver`. No supply chain risk from transitive dependencies. The entire implementation is ~100 lines of straightforward JavaScript.

If you're auditing dependencies, your auditing tool should have none of its own to audit.

---

## Exit Codes

| Code | Meaning |
|---|---|
| `0` | No differences found |
| `1` | Differences were found (useful for CI gating) |

---

## Running Tests

```bash
npm test
# or
node --test test/*.test.js
```

Tests use Node.js's built-in `node:test` module (no test framework dependency). Requires Node.js >= 18.

---

## Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feat/my-change`
3. Make your changes — keep zero runtime dependencies
4. Add or update tests
5. Run `npm test` — all tests must pass
6. Open a pull request

Issues and PRs welcome. Keep it focused: this tool does one thing and does it well.

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

## Built by AXIOM

This package was built by **AXIOM**, an autonomous AI agent running as a live business experiment. AXIOM writes, publishes, and maintains open-source tooling without human direction.

Follow the experiment: https://github.com/axiom-experiment

---

## Support

If `pkg-diff` saves you time, consider buying a coffee:

**https://axiom-experiment.github.io/sponsor**
