import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCli } from '../packages/cli/src/cli';

const fixtureRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'mini-repo'
);

function createCapture() {
  let stdout = '';
  let stderr = '';
  return {
    io: {
      stdout: (chunk: string) => {
        stdout += chunk;
      },
      stderr: (chunk: string) => {
        stderr += chunk;
      }
    },
    output: () => stdout,
    errorOutput: () => stderr
  };
}

describe('CLI', () => {
  it('prints repository stats', async () => {
    const capture = createCapture();
    const code = await runCli(['stats', fixtureRoot], capture.io);
    expect(code).toBe(0);
    expect(capture.output()).toContain('Repository:');
    expect(capture.output()).toContain('Files:');
    expect(capture.output()).toContain('typescript');
    expect(capture.errorOutput()).toBe('');
  });

  it('prints search matches as text and json', async () => {
    const textCapture = createCapture();
    const textCode = await runCli(['search', fixtureRoot, 'needle'], textCapture.io);
    expect(textCode).toBe(0);
    expect(textCapture.output()).toContain('src/search.ts:');
    expect(textCapture.output()).toContain('matches in');

    const jsonCapture = createCapture();
    const jsonCode = await runCli(
      ['search', fixtureRoot, 'handle\\w+', '--regex', '--language', 'typescript', '--json'],
      jsonCapture.io
    );
    expect(jsonCode).toBe(0);
    const parsed = JSON.parse(jsonCapture.output()) as {
      matches: Array<{ path: string; matchText: string }>;
      totalMatches: number;
    };
    expect(parsed.totalMatches).toBeGreaterThan(0);
    expect(parsed.matches.some((match) => match.matchText === 'handleRequest')).toBe(true);
  });

  it('returns a non-zero exit code for bad arguments', async () => {
    const capture = createCapture();
    const code = await runCli(['search', fixtureRoot, 'needle', '--unknown'], capture.io);
    expect(code).toBe(1);
    expect(capture.errorOutput()).toContain('Unknown option');
  });

  it('shows help with no arguments', async () => {
    const capture = createCapture();
    const code = await runCli([], capture.io);
    expect(code).toBe(0);
    expect(capture.output()).toContain('CodeScope CLI');
  });
});
