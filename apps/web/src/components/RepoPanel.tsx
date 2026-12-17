import type { FormEvent } from 'react';
import type { RepoInfo } from '../api';
import { formatBytes, formatCount } from '../format';

interface RepoPanelProps {
  repoPath: string;
  onRepoPathChange: (value: string) => void;
  onOpenPath: (event: FormEvent<HTMLFormElement>) => void;
  onOpenDemo: () => void;
  onBrowse: () => void;
  opening: boolean;
  error: string | null;
  repo: RepoInfo | null;
}

export function RepoPanel({
  repoPath,
  onRepoPathChange,
  onOpenPath,
  onOpenDemo,
  onBrowse,
  opening,
  error,
  repo
}: RepoPanelProps) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <span className="step-badge">1</span>
        <div>
          <h2>Repository</h2>
          <p className="panel-hint">Point CodeScope at a local directory.</p>
        </div>
      </div>

      <form className="stack" onSubmit={onOpenPath}>
        <label className="field-label" htmlFor="repo-path">
          Local path
        </label>
        <div className="input-row">
          <input
            id="repo-path"
            className="text-input"
            type="text"
            value={repoPath}
            onChange={(event) => onRepoPathChange(event.target.value)}
            placeholder="/path/to/repository"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="button subtle" type="button" onClick={onBrowse}>
            Browse…
          </button>
        </div>
        <div className="button-row">
          <button className="button primary" type="submit" disabled={opening || !repoPath.trim()}>
            {opening ? 'Opening…' : 'Open'}
          </button>
          <button className="button subtle" type="button" onClick={onOpenDemo} disabled={opening}>
            Open demo repository
          </button>
        </div>
      </form>

      {error ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : null}

      {repo ? (
        <div className="repo-stats" data-testid="repo-stats">
          <div className="repo-title-row">
            <div>
              <div className="repo-name">{repo.name}</div>
              <div className="repo-root" title={repo.root}>
                {repo.root}
              </div>
            </div>
          </div>
          <div className="stat-grid">
            <div className="stat-box">
              <span className="stat-value">{formatCount(repo.stats.totalFiles)}</span>
              <span className="stat-label">files</span>
            </div>
            <div className="stat-box">
              <span className="stat-value">{formatBytes(repo.stats.totalBytes)}</span>
              <span className="stat-label">total size</span>
            </div>
          </div>
          <div className="language-list">
            {repo.stats.languages.slice(0, 8).map((language) => (
              <span className="language-pill" key={language.language}>
                {language.language} <strong>{language.files}</strong>
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="muted">No repository is open yet. Use the demo repo to try it out.</p>
      )}
    </section>
  );
}
