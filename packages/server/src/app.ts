import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  scanRepository,
  searchFiles,
  SearchError,
  type RepoFile,
  type RepoStats,
  type SearchMode,
  type SearchOptions
} from '@codescope/core';

export interface AppOptions {
  staticDir?: string;
  demoRepoRoot?: string;
}

interface RepoRecord {
  id: string;
  name: string;
  root: string;
  files: RepoFile[];
  fileMap: Map<string, RepoFile>;
  stats: RepoStats;
}

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2'
};

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;

    req.on('data', (chunk: Buffer) => {
      if (tooLarge) {
        return;
      }
      body += chunk.toString('utf8');
      if (body.length > 1_000_000) {
        tooLarge = true;
        reject(new ApiError(413, 'Request body is too large'));
      }
    });
    req.on('end', () => {
      if (tooLarge) {
        return;
      }
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed: unknown = JSON.parse(body);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          resolve(parsed as Record<string, unknown>);
        } else {
          reject(new ApiError(400, 'Expected a JSON object body'));
        }
      } catch {
        reject(new ApiError(400, 'Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function parseNumberParam(
  params: URLSearchParams,
  name: string,
  fallback: number,
  min: number,
  max: number
): number {
  const raw = params.get(name);
  if (raw === null || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(Math.max(Math.floor(value), min), max);
}

function normalizeRelPath(input: string): string {
  const withSlashes = input.replaceAll('\\', '/');
  if (!withSlashes || withSlashes.includes('\0') || withSlashes.startsWith('/')) {
    throw new ApiError(400, 'Invalid file path');
  }
  const normalized = path.posix.normalize(withSlashes);
  if (
    !normalized ||
    normalized === '.' ||
    normalized === '..' ||
    normalized.startsWith('../') ||
    normalized.startsWith('/')
  ) {
    throw new ApiError(400, 'Invalid file path');
  }
  return normalized;
}

export function createApp(options: AppOptions = {}): Server {
  const registry = new Map<string, RepoRecord>();
  const staticDir = options.staticDir ? path.resolve(options.staticDir) : undefined;
  const demoRepoRoot =
    options.demoRepoRoot ?? path.resolve(process.cwd(), 'fixtures', 'mini-repo');

  async function defaultBrowsePath(): Promise<string> {
    const configured = process.env.CODESCOPE_BROWSE_START
      ? path.resolve(process.env.CODESCOPE_BROWSE_START)
      : null;
    if (configured) {
      return configured;
    }
    const home = os.homedir();
    try {
      const stat = await fs.stat(home);
      if (stat.isDirectory()) {
        return home;
      }
    } catch {
      // Fall back to the server working directory below.
    }
    return process.cwd();
  }

  async function isRepositoryDirectory(dirPath: string): Promise<boolean> {
    try {
      await fs.access(path.join(dirPath, '.git'));
      return true;
    } catch {
      return false;
    }
  }

  async function handleDirectoryListing(url: URL): Promise<Record<string, unknown>> {
    const requested = url.searchParams.get('path');
    const target = requested?.trim() ? path.resolve(requested.trim()) : await defaultBrowsePath();

    let entries;
    try {
      const stat = await fs.stat(target);
      if (!stat.isDirectory()) {
        throw new ApiError(400, `Path is not a directory: ${target}`);
      }
      entries = await fs.readdir(target, { withFileTypes: true });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : 'Unable to read directory';
      throw new ApiError(400, `Unable to read directory: ${message}`);
    }

    const directoryEntries = entries.filter((entry) => entry.isDirectory());
    const directories = await Promise.all(
      directoryEntries.map(async (entry) => {
        const childPath = path.join(target, entry.name);
        return {
          name: entry.name,
          path: childPath,
          isRepository: await isRepositoryDirectory(childPath)
        };
      })
    );
    directories.sort((a, b) => {
      const hiddenDelta = Number(a.name.startsWith('.')) - Number(b.name.startsWith('.'));
      return hiddenDelta || a.name.localeCompare(b.name);
    });

    const parent = path.dirname(target);
    return {
      path: target,
      parent: parent === target ? null : parent,
      directories,
      defaultPath: await defaultBrowsePath()
    };
  }

  async function openRepository(inputPath: string): Promise<Record<string, unknown>> {
    const trimmed = inputPath.trim();
    if (!trimmed) {
      throw new ApiError(400, 'Repository path cannot be empty');
    }
    const resolved = path.resolve(trimmed);
    let scan;
    try {
      scan = await scanRepository(resolved);
    } catch (error) {
      throw new ApiError(400, error instanceof Error ? error.message : 'Unable to open repository');
    }
    const id = randomUUID();
    const record: RepoRecord = {
      id,
      name: path.basename(scan.root) || scan.root,
      root: scan.root,
      files: scan.files,
      fileMap: new Map(scan.files.map((file) => [file.relPath, file])),
      stats: scan.stats
    };
    registry.set(id, record);
    return {
      id: record.id,
      name: record.name,
      root: record.root,
      stats: record.stats
    };
  }

  async function handleSearch(url: URL): Promise<Record<string, unknown>> {
    const repoId = url.searchParams.get('repoId');
    if (!repoId) {
      throw new ApiError(400, 'Missing repoId parameter');
    }
    const repo = registry.get(repoId);
    if (!repo) {
      throw new ApiError(404, 'Repository not found. Open it again.');
    }
    const pattern = url.searchParams.get('q') ?? '';
    if (!pattern) {
      throw new ApiError(400, 'Query parameter q is required');
    }

    const mode: SearchMode = url.searchParams.get('mode') === 'regex' ? 'regex' : 'literal';
    const searchOptions: SearchOptions = {
      pattern,
      mode,
      caseSensitive: url.searchParams.get('caseSensitive') === 'true',
      wholeWord: url.searchParams.get('wholeWord') === 'true',
      language: url.searchParams.get('language') || undefined,
      pathFilter: url.searchParams.get('path') || undefined,
      contextLines: parseNumberParam(url.searchParams, 'context', 1, 0, 10),
      maxResults: parseNumberParam(url.searchParams, 'maxResults', 500, 1, 5000)
    };

    try {
      return { ...(await searchFiles(repo.files, searchOptions)) };
    } catch (error) {
      if (error instanceof SearchError) {
        throw new ApiError(400, error.message);
      }
      throw error;
    }
  }

  async function handleFile(url: URL): Promise<Record<string, unknown>> {
    const repoId = url.searchParams.get('repoId');
    if (!repoId) {
      throw new ApiError(400, 'Missing repoId parameter');
    }
    const repo = registry.get(repoId);
    if (!repo) {
      throw new ApiError(404, 'Repository not found. Open it again.');
    }
    const rawPath = url.searchParams.get('path');
    if (!rawPath) {
      throw new ApiError(400, 'Missing path parameter');
    }
    const relPath = normalizeRelPath(rawPath);
    const file = repo.fileMap.get(relPath);
    if (!file) {
      throw new ApiError(404, 'File not found in the repository');
    }

    let content: string;
    try {
      content = await fs.readFile(file.absPath, 'utf8');
    } catch {
      throw new ApiError(404, 'File could not be read');
    }
    const lines = content.split(/\r?\n/);
    const totalLines = lines.length;
    const requestedLine = parseNumberParam(url.searchParams, 'line', 1, 1, totalLines);
    const radius = parseNumberParam(url.searchParams, 'radius', 20, 1, 200);
    const startLine = Math.max(1, requestedLine - radius);
    const endLine = Math.min(totalLines, requestedLine + radius);

    const previewLines = [];
    for (let lineNumber = startLine; lineNumber <= endLine; lineNumber += 1) {
      previewLines.push({ number: lineNumber, text: lines[lineNumber - 1] ?? '' });
    }

    return {
      path: file.relPath,
      language: file.language,
      totalLines,
      startLine,
      endLine,
      lines: previewLines
    };
  }

  async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const method = req.method ?? 'GET';
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { status: 'ok' });
      return;
    }

    if (method === 'POST' && pathname === '/api/repos') {
      const body = await readJsonBody(req);
      const target = body.path;
      if (typeof target !== 'string') {
        throw new ApiError(400, 'Expected path to be a string');
      }
      sendJson(res, 200, await openRepository(target));
      return;
    }

    if (method === 'POST' && pathname === '/api/repos/demo') {
      sendJson(res, 200, await openRepository(demoRepoRoot));
      return;
    }

    if (method === 'GET' && pathname === '/api/fs') {
      sendJson(res, 200, await handleDirectoryListing(url));
      return;
    }

    if (method === 'GET' && pathname === '/api/search') {
      sendJson(res, 200, await handleSearch(url));
      return;
    }

    if (method === 'GET' && pathname === '/api/file') {
      sendJson(res, 200, await handleFile(url));
      return;
    }

    throw new ApiError(404, 'API route not found');
  }

  async function serveStatic(res: ServerResponse, url: URL): Promise<void> {
    if (!staticDir) {
      sendJson(res, 404, { error: 'Static files are not configured' });
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      sendJson(res, 400, { error: 'Invalid URL path' });
      return;
    }

    const safeRoot = path.resolve(staticDir);
    const requestRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    let candidate = path.resolve(safeRoot, requestRel);
    if (candidate !== safeRoot && !candidate.startsWith(`${safeRoot}${path.sep}`)) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }

    try {
      const stat = await fs.stat(candidate);
      if (stat.isDirectory()) {
        candidate = path.join(candidate, 'index.html');
      }
    } catch {
      if (path.extname(requestRel) === '') {
        candidate = path.join(safeRoot, 'index.html');
      }
    }

    let data: Buffer;
    try {
      data = await fs.readFile(candidate);
    } catch {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    const contentType = MIME_TYPES[path.extname(candidate).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    });
    res.end(data);
  }

  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');

    if (isApi) {
      handleApi(req, res, url).catch((error: unknown) => {
        if (error instanceof ApiError) {
          sendJson(res, error.status, { error: error.message });
          return;
        }
        if (error instanceof SearchError) {
          sendJson(res, 400, { error: error.message });
          return;
        }
        const message = error instanceof Error ? error.message : 'Unexpected server error';
        sendJson(res, 500, { error: message });
      });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    serveStatic(res, url).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Static file error';
      sendJson(res, 500, { error: message });
    });
  });
}
