import { afterEach, describe, expect, it } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  detectLanguage,
  scanRepository,
  searchFiles,
  SearchError,
  type SearchOptions
} from '@codescope/core';

const fixtureRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'mini-repo'
);

const tempDirs: string[] = [];

async function makeTempRepo(files: Record<string, string | Buffer>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codescope-test-'));
  tempDirs.push(dir);
  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, content);
  }
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

describe('language detection', () => {
  it('maps extensions and filenames', () => {
    expect(detectLanguage('src/app.ts')).toBe('typescript');
    expect(detectLanguage('src/view.tsx')).toBe('typescript');
    expect(detectLanguage('scripts/tool.js')).toBe('javascript');
    expect(detectLanguage('README.md')).toBe('markdown');
    expect(detectLanguage('Dockerfile')).toBe('docker');
    expect(detectLanguage('LICENSE')).toBe('text');
  });
});

describe('repository scanner', () => {
  it('skips ignored, binary, and oversize files and reports stats', async () => {
    const dir = await makeTempRepo({
      '.gitignore': '*.log\nignored-dir/\n',
      'src/app.ts': 'export const needle = 1;\n',
      'README.md': '# Demo\n',
      'debug.log': 'ignore me\n',
      'ignored-dir/hidden.ts': 'export const hidden = true;\n',
      'node_modules/pkg/index.js': 'module.exports = 1;\n',
      '.git/config': '[core]\n',
      'binary.bin': Buffer.from([0, 1, 2, 3])
    });

    const scan = await scanRepository(dir);
    expect(scan.files.map((file) => file.relPath)).toEqual(['.gitignore', 'README.md', 'src/app.ts']);
    expect(scan.stats.totalFiles).toBe(3);
    expect(scan.stats.languages.find((item) => item.language === 'typescript')?.files).toBe(1);

    await fs.writeFile(path.join(dir, 'big.txt'), 'x'.repeat(100));
    const limited = await scanRepository(dir, { maxFileBytes: 50 });
    expect(limited.files.some((file) => file.relPath === 'big.txt')).toBe(false);
  });

  it('rejects a missing path', async () => {
    await expect(scanRepository('/definitely/not/a/real/codescope/path')).rejects.toThrow(
      /does not exist/
    );
  });
});

describe('search', () => {
  async function fixtureFiles() {
    const scan = await scanRepository(fixtureRoot);
    return scan.files;
  }

  it('finds literal matches in the fixture repo', async () => {
    const files = await fixtureFiles();
    const result = await searchFiles(files, { pattern: 'needle', mode: 'literal' });
    expect(result.totalMatches).toBeGreaterThan(4);
    expect(result.filesMatched).toBeGreaterThanOrEqual(4);
    expect(result.truncated).toBe(false);
    const paths = new Set(result.matches.map((match) => match.path));
    expect(paths.has('docs/guide.md')).toBe(true);
    expect(paths.has('src/search.ts')).toBe(true);
    expect(paths.has('src/server.ts')).toBe(true);
    expect(paths.has('src/utils.js')).toBe(true);
    expect(paths.has('styles/main.css')).toBe(false);
    for (const match of result.matches) {
      expect(match.lineText.toLowerCase()).toContain('needle');
      expect(match.column).toBeGreaterThanOrEqual(1);
    }
  });

  it('handles case sensitivity and whole-word matching', async () => {
    const dir = await makeTempRepo({
      'sample.txt': 'needle here\nneedlepoint\nA needle.\nNeedle\n'
    });
    const scan = await scanRepository(dir);

    const wholeWord = await searchFiles(scan.files, {
      pattern: 'needle',
      mode: 'literal',
      wholeWord: true
    });
    expect(wholeWord.matches.map((match) => match.line)).toEqual([1, 3, 4]);
    expect(wholeWord.matches[2]?.matchText).toBe('Needle');

    const caseSensitive = await searchFiles(scan.files, {
      pattern: 'Needle',
      mode: 'literal',
      caseSensitive: true
    });
    expect(caseSensitive.matches.map((match) => match.line)).toEqual([4]);
  });

  it('supports regex, language, path filters, context, and result limits', async () => {
    const files = await fixtureFiles();
    const regex = await searchFiles(files, {
      pattern: 'handle\\w+',
      mode: 'regex',
      language: 'typescript',
      contextLines: 1
    });
    expect(regex.matches.length).toBeGreaterThan(0);
    for (const match of regex.matches) {
      expect(match.path.endsWith('.ts')).toBe(true);
      expect(match.matchText.startsWith('handle')).toBe(true);
      expect(match.contextBefore.length).toBeLessThanOrEqual(1);
      expect(match.contextAfter.length).toBeLessThanOrEqual(1);
    }
    expect(regex.matches.some((match) => match.matchText === 'handleRequest')).toBe(true);

    const filtered = await searchFiles(files, {
      pattern: 'needle',
      mode: 'literal',
      pathFilter: 'src/**/*.ts',
      language: 'typescript'
    });
    expect(filtered.matches.length).toBeGreaterThan(0);
    for (const match of filtered.matches) {
      expect(match.path.startsWith('src/')).toBe(true);
      expect(match.path.endsWith('.ts')).toBe(true);
    }

    const javascriptOnly = await searchFiles(files, {
      pattern: 'needle',
      mode: 'literal',
      language: 'javascript'
    });
    expect(javascriptOnly.matches.every((match) => match.path.endsWith('.js'))).toBe(true);

    const limitedOptions: SearchOptions = {
      pattern: 'needle',
      mode: 'literal',
      maxResults: 1
    };
    const limited = await searchFiles(files, limitedOptions);
    expect(limited.matches).toHaveLength(1);
    expect(limited.totalMatches).toBeGreaterThan(1);
    expect(limited.truncated).toBe(true);
  });

  it('rejects empty queries and invalid regexes', async () => {
    const files = await fixtureFiles();
    await expect(searchFiles(files, { pattern: '', mode: 'literal' })).rejects.toThrow(
      SearchError
    );
    await expect(searchFiles(files, { pattern: '[', mode: 'regex' })).rejects.toThrow(
      /Invalid regular expression/
    );
  });
});
