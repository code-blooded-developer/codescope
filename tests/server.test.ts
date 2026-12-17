import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../packages/server/src/app';

const fixtureRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'mini-repo'
);

let server: ReturnType<typeof createApp>;
let baseUrl = '';
let repoId = '';

async function jsonResponse<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

beforeAll(async () => {
  server = createApp({ demoRepoRoot: fixtureRoot });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe('HTTP API', () => {
  it('reports health', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    expect(response.status).toBe(200);
    expect(await jsonResponse<{ status: string }>(response)).toEqual({ status: 'ok' });
  });

  it('opens the demo repository', async () => {
    const response = await fetch(`${baseUrl}/api/repos/demo`, { method: 'POST' });
    expect(response.status).toBe(200);
    const repo = await jsonResponse<{
      id: string;
      name: string;
      root: string;
      stats: { totalFiles: number };
    }>(response);
    expect(repo.id).toBeTruthy();
    expect(repo.name).toBe('mini-repo');
    expect(repo.stats.totalFiles).toBeGreaterThan(4);
    repoId = repo.id;
  });

  it('lists directories for the folder picker', async () => {
    const params = new URLSearchParams({ path: fixtureRoot });
    const response = await fetch(`${baseUrl}/api/fs?${params.toString()}`);
    expect(response.status).toBe(200);
    const listing = await jsonResponse<{
      path: string;
      parent: string | null;
      directories: Array<{ name: string; path: string; isRepository: boolean }>;
      defaultPath: string;
    }>(response);
    expect(listing.path).toBe(fixtureRoot);
    expect(listing.parent).toBe(path.dirname(fixtureRoot));
    expect(listing.directories.some((entry) => entry.name === 'src')).toBe(true);
    expect(listing.directories.every((entry) => typeof entry.path === 'string')).toBe(true);
    expect(listing.defaultPath).toBeTruthy();

    const badParams = new URLSearchParams({ path: '/not/a/real/codescope-directory' });
    const badResponse = await fetch(`${baseUrl}/api/fs?${badParams.toString()}`);
    expect(badResponse.status).toBe(400);
  });

  it('rejects missing repo paths with a 400', async () => {
    const response = await fetch(`${baseUrl}/api/repos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: '/not/a/real/codescope-repo-path' })
    });
    expect(response.status).toBe(400);
    const payload = await jsonResponse<{ error: string }>(response);
    expect(payload.error).toMatch(/does not exist|Unable to open/i);
  });

  it('searches and returns matches', async () => {
    const params = new URLSearchParams({
      repoId,
      q: 'needle',
      mode: 'literal'
    });
    const response = await fetch(`${baseUrl}/api/search?${params.toString()}`);
    expect(response.status).toBe(200);
    const result = await jsonResponse<{
      totalMatches: number;
      matches: Array<{ path: string; line: number; lineText: string }>;
    }>(response);
    expect(result.totalMatches).toBeGreaterThan(0);
    expect(result.matches.some((match) => match.path === 'src/search.ts')).toBe(true);
  });

  it('returns 400 for invalid regex queries', async () => {
    const params = new URLSearchParams({
      repoId,
      q: '[',
      mode: 'regex'
    });
    const response = await fetch(`${baseUrl}/api/search?${params.toString()}`);
    expect(response.status).toBe(400);
    const payload = await jsonResponse<{ error: string }>(response);
    expect(payload.error).toMatch(/Invalid regular expression/);
  });

  it('returns 404 for an unknown repository', async () => {
    const params = new URLSearchParams({ repoId: 'missing', q: 'needle' });
    const response = await fetch(`${baseUrl}/api/search?${params.toString()}`);
    expect(response.status).toBe(404);
  });

  it('returns a file preview with line numbers', async () => {
    const params = new URLSearchParams({
      repoId,
      path: 'src/search.ts',
      line: '8',
      radius: '2'
    });
    const response = await fetch(`${baseUrl}/api/file?${params.toString()}`);
    expect(response.status).toBe(200);
    const preview = await jsonResponse<{
      path: string;
      startLine: number;
      endLine: number;
      lines: Array<{ number: number; text: string }>;
    }>(response);
    expect(preview.path).toBe('src/search.ts');
    expect(preview.startLine).toBe(6);
    expect(preview.endLine).toBe(10);
    expect(preview.lines).toHaveLength(5);
    expect(preview.lines[2]?.number).toBe(8);
  });

  it('rejects path traversal attempts', async () => {
    const params = new URLSearchParams({
      repoId,
      path: '../../package.json',
      line: '1'
    });
    const response = await fetch(`${baseUrl}/api/file?${params.toString()}`);
    expect(response.status).toBe(400);
    const payload = await jsonResponse<{ error: string }>(response);
    expect(payload.error).toBe('Invalid file path');
  });

  it('returns 404 for files outside the scanned repository set', async () => {
    const params = new URLSearchParams({
      repoId,
      path: 'not-scanned.txt',
      line: '1'
    });
    const response = await fetch(`${baseUrl}/api/file?${params.toString()}`);
    expect(response.status).toBe(404);
  });
});
