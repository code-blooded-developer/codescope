import { useState, type FormEvent } from 'react';
import {
  api,
  type FilePreview as FilePreviewData,
  type RepoInfo,
  type SearchMatch,
  type SearchMode,
  type SearchResponse
} from './api';
import { FilePreview } from './components/FilePreview';
import { FolderPicker } from './components/FolderPicker';
import { RepoPanel } from './components/RepoPanel';
import { ResultList } from './components/ResultList';
import { SearchForm } from './components/SearchForm';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export default function App() {
  const [repoPath, setRepoPath] = useState('');
  const [repo, setRepo] = useState<RepoInfo | null>(null);
  const [opening, setOpening] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('literal');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [language, setLanguage] = useState('all');
  const [pathFilter, setPathFilter] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResponse | null>(null);

  const [selected, setSelected] = useState<SearchMatch | null>(null);
  const [preview, setPreview] = useState<FilePreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  async function openRepository(loader: () => Promise<RepoInfo>) {
    setOpening(true);
    setRepoError(null);
    try {
      const info = await loader();
      setRepo(info);
      setRepoPath(info.root);
      setResult(null);
      setSelected(null);
      setPreview(null);
      setPreviewError(null);
      setSearchError(null);
      setLanguage('all');
      setPathFilter('');
    } catch (error) {
      setRepoError(errorMessage(error));
    } finally {
      setOpening(false);
    }
  }

  function handleOpenPath(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!repoPath.trim()) {
      return;
    }
    const requestedPath = repoPath;
    void openRepository(() => api.openRepo(requestedPath));
  }

  function handleOpenDemo() {
    void openRepository(() => api.openDemoRepo());
  }

  function handlePickFolder(selectedPath: string) {
    setPickerOpen(false);
    setRepoPath(selectedPath);
    void openRepository(() => api.openRepo(selectedPath));
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!repo) {
      return;
    }
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setSearchError('Enter a query to search.');
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const response = await api.search({
        repoId: repo.id,
        query: trimmedQuery,
        mode,
        caseSensitive,
        wholeWord,
        language,
        pathFilter,
        contextLines: 1,
        maxResults: 500
      });
      setResult(response);
      setSelected(null);
      setPreview(null);
      setPreviewError(null);
    } catch (error) {
      setSearchError(errorMessage(error));
      setResult(null);
    } finally {
      setSearching(false);
    }
  }

  async function handleSelectMatch(match: SearchMatch) {
    if (!repo) {
      return;
    }
    setSelected(match);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreview(null);
    try {
      const filePreview = await api.getFile(repo.id, match.path, match.line, 25);
      setPreview(filePreview);
    } catch (error) {
      setPreviewError(errorMessage(error));
    } finally {
      setPreviewLoading(false);
    }
  }

  const languages = repo ? repo.stats.languages.map((item) => item.language) : [];

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ⌕
          </span>
          <div>
            <h1>CodeScope</h1>
            <p>Local source code search</p>
          </div>
        </div>
        <div className="header-note">TypeScript · localhost · no network required</div>
      </header>

      <main className="layout">
        <aside className="sidebar">
          <RepoPanel
            repoPath={repoPath}
            onRepoPathChange={setRepoPath}
            onOpenPath={handleOpenPath}
            onOpenDemo={handleOpenDemo}
            onBrowse={() => setPickerOpen(true)}
            opening={opening}
            error={repoError}
            repo={repo}
          />
          <SearchForm
            hasRepo={repo !== null}
            query={query}
            onQueryChange={setQuery}
            mode={mode}
            onModeChange={setMode}
            caseSensitive={caseSensitive}
            onCaseSensitiveChange={setCaseSensitive}
            wholeWord={wholeWord}
            onWholeWordChange={setWholeWord}
            language={language}
            onLanguageChange={setLanguage}
            languages={languages}
            pathFilter={pathFilter}
            onPathFilterChange={setPathFilter}
            searching={searching}
            onSubmit={handleSearch}
          />
        </aside>

        <section className="workspace">
          <ResultList
            result={result}
            searching={searching}
            error={searchError}
            selected={selected}
            hasRepo={repo !== null}
            onSelect={(match) => void handleSelectMatch(match)}
          />
          <FilePreview
            preview={preview}
            loading={previewLoading}
            error={previewError}
            match={selected}
          />
        </section>
      </main>

      {pickerOpen ? (
        <FolderPicker
          initialPath={repoPath}
          onSelect={handlePickFolder}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
    </div>
  );
}
