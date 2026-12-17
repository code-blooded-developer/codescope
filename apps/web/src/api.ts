export type SearchMode = 'literal' | 'regex';

export interface LanguageStat {
  language: string;
  files: number;
  bytes: number;
}

export interface RepoStats {
  totalFiles: number;
  totalBytes: number;
  languages: LanguageStat[];
  scannedAt: string;
}

export interface RepoInfo {
  id: string;
  name: string;
  root: string;
  stats: RepoStats;
}

export interface DirectoryEntry {
  name: string;
  path: string;
  isRepository: boolean;
}

export interface DirectoryListing {
  path: string;
  parent: string | null;
  directories: DirectoryEntry[];
  defaultPath: string;
}

export interface SearchMatch {
  path: string;
  line: number;
  column: number;
  lineText: string;
  matchText: string;
  contextBefore: string[];
  contextAfter: string[];
}

export interface SearchResponse {
  matches: SearchMatch[];
  totalMatches: number;
  filesScanned: number;
  filesMatched: number;
  truncated: boolean;
  elapsedMs: number;
}

export interface FilePreviewLine {
  number: number;
  text: string;
}

export interface FilePreview {
  path: string;
  language: string;
  totalLines: number;
  startLine: number;
  endLine: number;
  lines: FilePreviewLine[];
}

export interface SearchRequest {
  repoId: string;
  query: string;
  mode: SearchMode;
  caseSensitive: boolean;
  wholeWord: boolean;
  language: string;
  pathFilter: string;
  contextLines?: number;
  maxResults?: number;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new Error('Unable to reach the local CodeScope server.');
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  health(): Promise<{ status: string }> {
    return request('/api/health');
  },
  openRepo(path: string): Promise<RepoInfo> {
    return request('/api/repos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path })
    });
  },
  openDemoRepo(): Promise<RepoInfo> {
    return request('/api/repos/demo', { method: 'POST' });
  },
  listDirectory(targetPath?: string): Promise<DirectoryListing> {
    const query = targetPath?.trim() ? `?${new URLSearchParams({ path: targetPath.trim() }).toString()}` : '';
    return request(`/api/fs${query}`);
  },
  search(params: SearchRequest): Promise<SearchResponse> {
    const query = new URLSearchParams({
      repoId: params.repoId,
      q: params.query,
      mode: params.mode,
      caseSensitive: String(params.caseSensitive),
      wholeWord: String(params.wholeWord)
    });
    if (params.language && params.language !== 'all') {
      query.set('language', params.language);
    }
    if (params.pathFilter.trim()) {
      query.set('path', params.pathFilter.trim());
    }
    if (params.contextLines !== undefined) {
      query.set('context', String(params.contextLines));
    }
    if (params.maxResults !== undefined) {
      query.set('maxResults', String(params.maxResults));
    }
    return request(`/api/search?${query.toString()}`);
  },
  getFile(repoId: string, filePath: string, line: number, radius = 20): Promise<FilePreview> {
    const query = new URLSearchParams({
      repoId,
      path: filePath,
      line: String(line),
      radius: String(radius)
    });
    return request(`/api/file?${query.toString()}`);
  }
};
