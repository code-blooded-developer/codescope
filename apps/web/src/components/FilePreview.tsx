import { useEffect, useRef } from 'react';
import type { FilePreview as FilePreviewData, SearchMatch } from '../api';
import { HighlightedLine } from './HighlightedLine';

interface FilePreviewProps {
  preview: FilePreviewData | null;
  loading: boolean;
  error: string | null;
  match: SearchMatch | null;
}

export function FilePreview({ preview, loading, error, match }: FilePreviewProps) {
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ block: 'center' });
  }, [preview, match]);

  if (error) {
    return (
      <div className="preview-panel panel">
        <div className="notice error" role="alert">
          {error}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="preview-panel panel">
        <div className="empty-state">
          <div className="spinner" aria-hidden="true" />
          <p>Loading file…</p>
        </div>
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="preview-panel panel preview-placeholder">
        <div className="empty-state">
          <div className="empty-icon">▤</div>
          <h3>File preview</h3>
          <p>Select a result to inspect the surrounding source code.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="preview-panel panel" data-testid="file-preview">
      <div className="preview-header">
        <span className="result-path">{preview.path}</span>
        <span className="summary-meta">
          {preview.language} · lines {preview.startLine}–{preview.endLine} of {preview.totalLines}
        </span>
      </div>
      <div className="file-code">
        {preview.lines.map((line) => {
          const active = match !== null && match.path === preview.path && match.line === line.number;
          return (
            <div
              key={line.number}
              ref={active ? activeLineRef : undefined}
              className={active ? 'file-line active' : 'file-line'}
              data-line-number={line.number}
            >
              <span className="file-gutter">{line.number}</span>
              <code>
                {active && match ? (
                  <HighlightedLine
                    line={line.text}
                    matchText={match.matchText}
                    column={match.column}
                  />
                ) : (
                  line.text || ' '
                )}
              </code>
            </div>
          );
        })}
      </div>
    </div>
  );
}
