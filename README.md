# CodeScope

CodeScope is a local source code search tool with a web UI and a matching CLI. It scans a directory for text files, reports repository statistics, and searches code with literal or regular-expression queries, filters, context lines, and a file preview.

Everything runs locally on your machine. There is no external service, account, or network dependency.

## Features

- Open any local repository directory manually or with the built-in folder picker, and get file counts, total size, and language breakdown
- Skips common generated directories (`.git`, `node_modules`, `dist`, `build`, `coverage`, and similar), respects a basic subset of `.gitignore`, and ignores binary and oversize files
- Literal and regex search with case-sensitive and whole-word options
- Language and path filters (substring or glob such as `src/**/*.ts`)
- Results show highlighted matches with surrounding context lines
- Click a result to preview the file around the matching line
- CLI with `stats` and `search` commands, including a `--json` mode
- Unit, API integration, CLI, and Playwright browser smoke tests

## Quick start

Requires Node.js 22 or newer.

```bash
npm install
npm run build
npm start
```

Open <http://127.0.0.1:3001> in a browser, then click **Open demo repository** or enter the absolute path of a local repository.

### Development

Run the built server on port `3001`:

```bash
npm run build -w @codescope/core
npm run build -w @codescope/server
npm run build -w @codescope/cli
node packages/server/dist/index.js
```

Run the Vite dev server on port `5173` in another terminal:

```bash
npm run dev -w @codescope/web
```

Vite proxies `/api` requests to the server on port `3001`.

## CLI usage

```bash
npm run cli -- stats fixtures/mini-repo
npm run cli -- search fixtures/mini-repo needle
npm run cli -- search fixtures/mini-repo 'handle\w+' --regex --language typescript --json
npm run cli -- search fixtures/mini-repo needle --word --case-sensitive --context 2
```

Options for `search`:

| Option | Meaning |
| --- | --- |
| `--regex` | Treat the query as a regular expression |
| `--case-sensitive` | Match case |
| `--word` | Match whole words |
| `--language <lang>` | Filter by detected language |
| `--path <filter>` | Filter paths by substring or glob |
| `--context <lines>` | Number of context lines (default `1`) |
| `--max-results <n>` | Maximum results printed (default `500`) |
| `--json` | Print the full search result as JSON |

## Testing

```bash
npm test
npm run test:e2e
```

`npm test` runs the Vitest suite for the core scanner/search library, HTTP API, and CLI. `npm run test:e2e` builds the project and runs the Playwright smoke test against the built server using the installed Chrome channel.

## Project layout

```text
packages/core/    Scanner, ignore rules, language detection, search engine
packages/server/  Node HTTP API and static web server
packages/cli/     Command-line interface
apps/web/         React + Vite frontend
fixtures/         Synthetic demo repository for tests and the UI
tests/            Vitest unit and integration tests
playwright/       Browser smoke test
```

## Parser scope and limitations

The current starter only performs text scanning; no parser or fact extraction exists yet. The planned parser is a hand-written TypeScript/JavaScript lexer and recursive-descent parser, not the TypeScript compiler API.

- **Initial syntax scope:** imports/exports, functions and arrow functions, classes and methods, calls and arguments, assignments, member access, basic control flow, and async markers.
- **Unsupported syntax:** recorded as parse diagnostics and skipped without crashing the scan. The grammar can be widened in later sessions.
- **Call resolution:** initially resolved by identifier name and import path only, not by a full type checker. Known cases that are not resolved correctly — ambiguous same-name calls, re-exports and star imports, path aliases, and dynamic `import()`/`require()` — will be documented and captured as unresolved facts or diagnostics in parser fixtures.
- **File-write facts:** initially limited to a short fixed list of Node `fs` calls: `fs.writeFile`, `fs.writeFileSync`, `fs.appendFile`, `fs.appendFileSync`, `fs.createWriteStream`, `fs.promises.writeFile`, and `fs.promises.appendFile`. Calls outside this list are not treated as write facts yet.

## Current limitations and roadmap

The starter implementation intentionally uses a simple brute-force text scan for every search and has no persistent index, parser, or query engine yet. Planned work:

1. **Index and exact verification:** immutable content-addressed segments, persistent on-disk trigram index with compressed postings, an on-disk format, and exact candidate verification with results matching the brute-force scanner; publish the manifest atomically with fsync and rename.
2. **Scale and benchmark:** worker-thread indexing and query execution plus a seeded synthetic ~1 GB source-like corpus generator and benchmark suite (200 realistic queries under 100 ms, no-trigram fallback measured separately).
3. **Parser and fact extraction:** own TypeScript/JavaScript lexer and recursive-descent parser extracting definitions, calls, imports, and file-write effects into the same segmented store, with parser fixtures and diagnostics.
4. **Datalog engine:** semi-naive Datalog evaluation with stratified negation, indexed joins and a join planner. Text matches become a relation, so queries can mix regex hits with structural facts (for example, functions matching `/retry/i` that transitively reach a file write) and the planner chooses between a trigram probe and a fact scan; results must match a naive fixpoint evaluator.
5. **UI and diagnostics:** query-plan panel, parser diagnostics, virtualized large-result UI, and index statistics.
6. **Later:** incremental crash-safe index updates with content-addressed caching, and an own linear-time regex engine replacing the host regular-expression engine.
