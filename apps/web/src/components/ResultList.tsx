import type { SearchMatch, SearchResponse } from '../api';
import { formatCount } from '../format';
import { HighlightedLine } from './HighlightedLine';

interface ResultListProps {
  result: SearchResponse | null;
  searching: boolean;
  error: string | null;
  selected: SearchMatch | null;
  hasRepo: boolean;
  onSelect: (match: SearchMatch) => void;
}

function isSameMatch(a: SearchMatch | null, b: SearchMatch): boolean {
  return (
    a !== null &&
    a.path === b.path &&
    a.line === b.line &&
    a.column === b.column &&
    a.matchText === b.matchText
  );
}

export function ResultList({
  result,
  searching,
  error,
  selected,
  hasRepo,
  onSelect
}: ResultListProps) {
  if (error) {
    return (
      <div className="results-panel panel" role="alert">
        <div className="notice error">{error}</div>
      </div>
    );
  }

  if (searching) {
    return (
      <div className="results-panel panel">
        <div className="empty-state">
          <div className="spinner" aria-hidden="true" />
          <p>Scanning files…</p>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="results-panel panel">
        <div className="empty-state" data-testid="results-empty">
          <div className="empty-icon">⌕</div>
          <h3>{hasRepo ? 'Ready to search' : 'Open a repository to begin'}</h3>
          <p>
            {hasRepo
              ? 'Enter a query in the sidebar to search every text file in the repository.'
              : 'Type a local path or open the bundled demo repository from the sidebar.'}
          </p>
        </div>
      </div>
    );
  }

  if (result.matches.length === 0) {
    return (
      <div className="results-panel panel">
        <div className="empty-state">
          <div className="empty-icon">∅</div>
          <h3>No matches found</h3>
          <p>
            Scanned {formatCount(result.filesScanned)} files in {result.elapsedMs} ms. Try a
            different query or clear the filters.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="results-panel panel">
      <div className="results-summary">
        <span>
          <strong>{formatCount(result.totalMatches)}</strong>{' '}
          {result.totalMatches === 1 ? 'match' : 'matches'} in{' '}
          <strong>{formatCount(result.filesMatched)}</strong>{' '}
          {result.filesMatched === 1 ? 'file' : 'files'}
        </span>
        <span className="summary-meta">
          {formatCount(result.filesScanned)} scanned · {result.elapsedMs} ms
        </span>
      </div>
      {result.truncated ? (
        <div className="notice info">
          Showing the first {formatCount(result.matches.length)} matches. Refine the query to see
          the rest.
        </div>
      ) : null}
      <div className="result-list" data-testid="results">
        {result.matches.map((match, index) => {
          const active = isSameMatch(selected, match);
          return (
            <button
              type="button"
              key={`${match.path}:${match.line}:${match.column}:${index}`}
              className={active ? 'result-item active' : 'result-item'}
              onClick={() => onSelect(match)}
              data-testid="result-item"
            >
              <div className="result-header">
                <span className="result-path">{match.path}</span>
                <span className="result-location">
                  line {match.line}, col {match.column}
                </span>
              </div>
              <div className="snippet">
                {match.contextBefore.map((line, contextIndex) => (
                  <div className="snippet-line context" key={`before-${contextIndex}`}>
                    <span className="snippet-gutter" />
                    <code>{line || ' '}</code>
                  </div>
                ))}
                <div className="snippet-line primary">
                  <span className="snippet-gutter">{match.line}</span>
                  <code>
                    <HighlightedLine
                      line={match.lineText}
                      matchText={match.matchText}
                      column={match.column}
                    />
                  </code>
                </div>
                {match.contextAfter.map((line, contextIndex) => (
                  <div className="snippet-line context" key={`after-${contextIndex}`}>
                    <span className="snippet-gutter" />
                    <code>{line || ' '}</code>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
