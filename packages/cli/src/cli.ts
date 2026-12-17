import { scanRepository, searchFiles, type SearchOptions, type SearchResult } from '@codescope/core';

export interface CliIo {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
}

const USAGE = `CodeScope CLI

Usage:
  codescope stats <repo-root>
  codescope search <repo-root> <query> [options]

Options:
  --regex                Treat query as a regular expression
  --case-sensitive       Match case
  --word                 Match whole words
  --language <lang>      Filter by language
  --path <filter>        Filter paths by substring or glob
  --context <lines>      Number of context lines (default 1)
  --max-results <n>      Maximum results to display (default 500)
  --json                 Print JSON output
  -h, --help             Show help
`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = units[0]!;
  for (let i = 1; i < units.length && value >= 1024; i += 1) {
    value /= 1024;
    unit = units[i]!;
  }
  return `${value.toFixed(1)} ${unit}`;
}

function formatSearchOutput(result: SearchResult): string {
  const lines: string[] = [];
  if (result.matches.length === 0) {
    lines.push('No matches.');
  } else {
    for (const match of result.matches) {
      lines.push(`${match.path}:${match.line}:${match.column}: ${match.lineText}`);
    }
  }
  lines.push('');
  const truncated = result.truncated ? ` (showing first ${result.matches.length})` : '';
  lines.push(
    `${result.totalMatches} matches in ${result.filesMatched} files (${result.filesScanned} files scanned, ${result.elapsedMs} ms)${truncated}`
  );
  return `${lines.join('\n')}\n`;
}

export async function runCli(
  argv: string[],
  io: CliIo = {
    stdout: (chunk) => process.stdout.write(chunk),
    stderr: (chunk) => process.stderr.write(chunk)
  }
): Promise<number> {
  const [command, ...rest] = argv;
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    io.stdout(USAGE);
    return 0;
  }

  if (command === 'stats') {
    const root = rest[0];
    if (!root) {
      io.stderr('Missing repository path.\n\n');
      io.stderr(USAGE);
      return 1;
    }
    try {
      const scan = await scanRepository(root);
      const lines = [
        `Repository: ${scan.root}`,
        `Files: ${scan.stats.totalFiles}`,
        `Size: ${formatBytes(scan.stats.totalBytes)}`,
        'Languages:'
      ];
      if (scan.stats.languages.length === 0) {
        lines.push('  (none)');
      } else {
        for (const stat of scan.stats.languages) {
          lines.push(`  ${stat.language}: ${stat.files} files, ${formatBytes(stat.bytes)}`);
        }
      }
      io.stdout(`${lines.join('\n')}\n`);
      return 0;
    } catch (error) {
      io.stderr(`${error instanceof Error ? error.message : 'Stats failed'}\n`);
      return 1;
    }
  }

  if (command === 'search') {
    const root = rest[0];
    const query = rest[1];
    if (!root || !query) {
      io.stderr('Usage: codescope search <repo-root> <query> [options]\n\n');
      io.stderr(USAGE);
      return 1;
    }

    const searchOptions: SearchOptions = {
      pattern: query,
      mode: 'literal',
      caseSensitive: false,
      wholeWord: false,
      contextLines: 1,
      maxResults: 500
    };
    let json = false;

    for (let i = 2; i < rest.length; i += 1) {
      const arg = rest[i]!;
      const nextValue = (): string => {
        const value = rest[i + 1];
        if (value === undefined) {
          throw new Error(`Missing value for ${arg}`);
        }
        i += 1;
        return value;
      };

      try {
        switch (arg) {
          case '--regex':
            searchOptions.mode = 'regex';
            break;
          case '--case-sensitive':
            searchOptions.caseSensitive = true;
            break;
          case '--word':
            searchOptions.wholeWord = true;
            break;
          case '--language':
            searchOptions.language = nextValue();
            break;
          case '--path':
            searchOptions.pathFilter = nextValue();
            break;
          case '--context':
            searchOptions.contextLines = Number(nextValue());
            break;
          case '--max-results':
            searchOptions.maxResults = Number(nextValue());
            break;
          case '--json':
            json = true;
            break;
          case '--help':
          case '-h':
            io.stdout(USAGE);
            return 0;
          default:
            throw new Error(`Unknown option: ${arg}`);
        }
      } catch (error) {
        io.stderr(`${error instanceof Error ? error.message : 'Invalid arguments'}\n\n`);
        io.stderr(USAGE);
        return 1;
      }
    }

    try {
      const scan = await scanRepository(root);
      const result = await searchFiles(scan.files, searchOptions);
      if (json) {
        io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      } else {
        io.stdout(formatSearchOutput(result));
      }
      return 0;
    } catch (error) {
      io.stderr(`${error instanceof Error ? error.message : 'Search failed'}\n`);
      return 1;
    }
  }

  io.stderr(`Unknown command: ${command}\n\n`);
  io.stderr(USAGE);
  return 1;
}
