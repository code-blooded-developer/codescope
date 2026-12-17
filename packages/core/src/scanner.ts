import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { LanguageStat, RepoFile, ScanResult } from './types.js';
import { detectLanguage } from './languages.js';
import { compileIgnoreRules, type IgnoreMatcher } from './ignore.js';

export const DEFAULT_IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.cache',
  '.turbo'
]);

const BINARY_SAMPLE_BYTES = 8192;
export const DEFAULT_MAX_FILE_BYTES = 5 * 1024 * 1024;

export interface ScanOptions {
  maxFileBytes?: number;
}

async function isProbablyBinary(absPath: string): Promise<boolean> {
  const handle = await fs.open(absPath, 'r');
  try {
    const buffer = Buffer.alloc(BINARY_SAMPLE_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, BINARY_SAMPLE_BYTES, 0);
    for (let i = 0; i < bytesRead; i += 1) {
      if (buffer[i] === 0) {
        return true;
      }
    }
    return false;
  } finally {
    await handle.close();
  }
}

async function loadIgnoreMatcher(root: string): Promise<IgnoreMatcher> {
  try {
    const content = await fs.readFile(path.join(root, '.gitignore'), 'utf8');
    return compileIgnoreRules(content);
  } catch {
    return () => false;
  }
}

function buildStats(files: RepoFile[]): ScanResult['stats'] {
  const languageMap = new Map<string, LanguageStat>();
  let totalBytes = 0;

  for (const file of files) {
    totalBytes += file.size;
    const stat = languageMap.get(file.language) ?? {
      language: file.language,
      files: 0,
      bytes: 0
    };
    stat.files += 1;
    stat.bytes += file.size;
    languageMap.set(file.language, stat);
  }

  return {
    totalFiles: files.length,
    totalBytes,
    languages: Array.from(languageMap.values()).sort(
      (a, b) => b.files - a.files || a.language.localeCompare(b.language)
    ),
    scannedAt: new Date().toISOString()
  };
}

export async function scanRepository(root: string, options: ScanOptions = {}): Promise<ScanResult> {
  const absRoot = path.resolve(root);
  let rootStat;
  try {
    rootStat = await fs.stat(absRoot);
  } catch {
    throw new Error(`Repository path does not exist: ${root}`);
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`Repository path is not a directory: ${root}`);
  }

  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const ignored = await loadIgnoreMatcher(absRoot);
  const files: RepoFile[] = [];

  async function walk(absDir: string, relDir: string): Promise<void> {
    const entries = await fs.readdir(absDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      const absPath = path.join(absDir, entry.name);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (DEFAULT_IGNORED_DIRS.has(entry.name)) {
          continue;
        }
        if (ignored(relPath, true)) {
          continue;
        }
        await walk(absPath, relPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }
      if (ignored(relPath, false)) {
        continue;
      }

      let size: number;
      try {
        const stat = await fs.stat(absPath);
        size = stat.size;
      } catch {
        continue;
      }
      if (size > maxFileBytes) {
        continue;
      }
      if (await isProbablyBinary(absPath)) {
        continue;
      }

      files.push({
        relPath,
        absPath,
        size,
        language: detectLanguage(relPath)
      });
    }
  }

  await walk(absRoot, '');
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  return {
    root: absRoot,
    files,
    stats: buildStats(files)
  };
}
