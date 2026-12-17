import { useCallback, useEffect, useState } from 'react';
import { api, type DirectoryListing } from '../api';

interface FolderPickerProps {
  initialPath: string;
  onSelect: (path: string) => void;
  onClose: () => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unable to load folders.';
}

export function FolderPicker({ initialPath, onSelect, onClose }: FolderPickerProps) {
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (targetPath?: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.listDirectory(targetPath);
      setListing(result);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const start = async () => {
      try {
        const result = await api.listDirectory(initialPath.trim() || undefined);
        if (!cancelled) {
          setListing(result);
        }
      } catch (initialError) {
        if (!cancelled && initialPath.trim()) {
          try {
            const fallback = await api.listDirectory();
            if (!cancelled) {
              setListing(fallback);
              setError(
                `Could not open "${initialPath.trim()}". Showing the home folder instead.`
              );
            }
          } catch (fallbackError) {
            if (!cancelled) {
              setError(errorMessage(fallbackError));
            }
          }
        } else if (!cancelled) {
          setError(errorMessage(initialError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
    };
  }, [initialPath]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function goTo(targetPath: string) {
    await load(targetPath);
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="folder-picker-title"
        data-testid="folder-picker"
      >
        <div className="modal-header">
          <div>
            <h2 id="folder-picker-title">Choose a repository folder</h2>
            <p className="panel-hint">Browse local folders on this machine.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close folder picker">
            ×
          </button>
        </div>

        <div className="folder-toolbar">
          <button
            type="button"
            className="button subtle small"
            onClick={() => listing?.parent && void goTo(listing.parent)}
            disabled={!listing?.parent || loading}
          >
            ↑ Up
          </button>
          <div className="folder-path" title={listing?.path ?? ''}>
            {listing?.path ?? 'Loading…'}
          </div>
          <button
            type="button"
            className="button subtle small"
            onClick={() => void load()}
            disabled={loading}
          >
            Home
          </button>
        </div>

        {error ? (
          <div className="notice error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="folder-list">
          {loading ? (
            <div className="empty-state compact">
              <div className="spinner" aria-hidden="true" />
              <p>Loading folders…</p>
            </div>
          ) : null}
          {!loading && listing && listing.directories.length === 0 ? (
            <div className="empty-state compact">
              <p>No subfolders here. You can open this folder directly.</p>
            </div>
          ) : null}
          {!loading
            ? listing?.directories.map((directory) => (
                <button
                  type="button"
                  className="folder-row"
                  key={directory.path}
                  onClick={() => void goTo(directory.path)}
                  title={directory.path}
                >
                  <span className="folder-icon" aria-hidden="true">
                    ▸
                  </span>
                  <span className="folder-name">{directory.name}</span>
                  {directory.isRepository ? <span className="repo-badge">git repo</span> : null}
                </button>
              ))
            : null}
        </div>

        <div className="modal-footer">
          <span className="modal-note">
            {listing?.directories.some((directory) => directory.isRepository)
              ? 'Tip: folders marked “git repo” are version-control repositories.'
              : 'Pick a folder, then open it as a repository.'}
          </span>
          <div className="modal-actions">
            <button type="button" className="button subtle" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="button primary"
              disabled={!listing || loading}
              onClick={() => listing && onSelect(listing.path)}
            >
              Open this folder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
