import type { FormEvent } from 'react';
import type { SearchMode } from '../api';

interface SearchFormProps {
  hasRepo: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  mode: SearchMode;
  onModeChange: (value: SearchMode) => void;
  caseSensitive: boolean;
  onCaseSensitiveChange: (value: boolean) => void;
  wholeWord: boolean;
  onWholeWordChange: (value: boolean) => void;
  language: string;
  onLanguageChange: (value: string) => void;
  languages: string[];
  pathFilter: string;
  onPathFilterChange: (value: string) => void;
  searching: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function SearchForm({
  hasRepo,
  query,
  onQueryChange,
  mode,
  onModeChange,
  caseSensitive,
  onCaseSensitiveChange,
  wholeWord,
  onWholeWordChange,
  language,
  onLanguageChange,
  languages,
  pathFilter,
  onPathFilterChange,
  searching,
  onSubmit
}: SearchFormProps) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <span className="step-badge">2</span>
        <div>
          <h2>Search</h2>
          <p className="panel-hint">Literal text or regular expression.</p>
        </div>
      </div>

      <form className="stack" onSubmit={onSubmit} data-testid="search-form">
        <label className="field-label" htmlFor="search-query">
          Query
        </label>
        <input
          id="search-query"
          className="text-input query-input"
          type="text"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search code…"
          disabled={!hasRepo}
          autoComplete="off"
          spellCheck={false}
          aria-label="Search query"
        />

        <div className="segmented" role="group" aria-label="Search mode">
          <button
            type="button"
            className={mode === 'literal' ? 'segment active' : 'segment'}
            onClick={() => onModeChange('literal')}
            aria-pressed={mode === 'literal'}
          >
            Literal
          </button>
          <button
            type="button"
            className={mode === 'regex' ? 'segment active' : 'segment'}
            onClick={() => onModeChange('regex')}
            aria-pressed={mode === 'regex'}
          >
            Regex
          </button>
        </div>

        <div className="checkbox-row">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(event) => onCaseSensitiveChange(event.target.checked)}
              disabled={!hasRepo}
            />
            Case sensitive
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={wholeWord}
              onChange={(event) => onWholeWordChange(event.target.checked)}
              disabled={!hasRepo}
            />
            Whole word
          </label>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label className="field-label" htmlFor="language-filter">
              Language
            </label>
            <select
              id="language-filter"
              className="select-input"
              value={language}
              onChange={(event) => onLanguageChange(event.target.value)}
              disabled={!hasRepo}
            >
              <option value="all">All languages</option>
              {languages.map((item) => (
                <option value={item} key={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="path-filter">
              Path filter
            </label>
            <input
              id="path-filter"
              className="text-input"
              type="text"
              value={pathFilter}
              onChange={(event) => onPathFilterChange(event.target.value)}
              placeholder="src/ or src/**/*.ts"
              disabled={!hasRepo}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>

        <button
          className="button primary search-submit"
          type="submit"
          disabled={!hasRepo || searching || !query.trim()}
        >
          {searching ? 'Searching…' : 'Search'}
        </button>
      </form>
    </section>
  );
}
