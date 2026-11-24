import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStructureSearch } from '@/api/queries';
import { paths } from '@/app/paths';
import { OrganIcon, structureIcon } from '@/components/icons/OrganIcon';
import { Badge } from '@/components/ui';
import { useIsTextOnly } from '@/features/viewer/useModel';
import { useDebouncedValue, useDismiss } from '@/lib/hooks';
import { matchReason, rankByRelevance } from '@/lib/searchMatch';
import { useAnatomyStore } from '@/stores/anatomyStore';
import styles from './GlobalSearch.module.css';

const MAX_RESULTS = 6;

/**
 * Top-bar anatomy search (FR-006/007/008). ARIA combobox with a listbox popup.
 * Selecting a result routes through setSelected, so it yields the same anatomy ID as tree selection.
 */
export function GlobalSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setSelected = useAnatomyStore((s) => s.setSelected);
  const isTextOnly = useIsTextOnly();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const debounced = useDebouncedValue(query.trim(), 250);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  useDismiss(open, () => setOpen(false), [wrapRef]);

  // Fetch a wider page, then show the most relevant few (exact / prefix name matches first).
  const search = useStructureSearch({ search: debounced, pageSize: 50 }, debounced.length >= 2);
  const results =
    debounced.length >= 2
      ? rankByRelevance(search.data?.results ?? [], debounced).slice(0, MAX_RESULTS)
      : [];

  const choose = (id: string) => {
    setSelected(id, 'search');
    setOpen(false);
    setQuery('');
    navigate(paths.explorer({ structure: id }));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = results[active];
      if (open && target) choose(target.id);
      else if (query.trim()) {
        setOpen(false);
        navigate(paths.library(query.trim()));
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  const showPopup = open && debounced.length >= 2;

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <div className={styles.field}>
        <span className={styles.icon} aria-hidden="true">
          <Search size={16} />
        </span>
        <input
          ref={inputRef}
          className={styles.input}
          type="search"
          role="combobox"
          aria-label={t('search.label')}
          aria-expanded={showPopup}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showPopup && results[active] ? `${listId}-${active}` : undefined}
          placeholder={t('search.placeholder')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoComplete="off"
        />
      </div>
      {showPopup && (
        <div className={styles.listbox}>
          <ul id={listId} role="listbox" aria-label={t('search.label')}>
            {results.map((s, i) => {
              const reason = matchReason(s, debounced);
              return (
                // Keyboard selection happens in the combobox input (aria-activedescendant).
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                <li
                  key={s.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={styles.option}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(s.id)}
                >
                  <span className={styles.optionIcon}>
                    <OrganIcon name={structureIcon(s.id, s.structureGroup, s.systemId)} size={16} />
                  </span>
                  <span className={styles.optionText}>
                    <span className={styles.optionName}>{s.name}</span>
                    <span className={styles.optionMeta} style={{ display: 'block' }}>
                      {s.systemName} · {s.bodyRegion}
                      {reason.kind === 'synonym' &&
                        ` · ${t('search.matchSynonym', { synonym: reason.synonym })}`}
                    </span>
                  </span>
                  {isTextOnly(s.id) && <Badge tone="muted">{t('search.textOnly')}</Badge>}
                </li>
              );
            })}
          </ul>
          {search.isFetching && results.length === 0 && (
            <p className={styles.status} role="status">
              {t('search.loading')}
            </p>
          )}
          {!search.isFetching && results.length === 0 && (
            <p className={styles.status} role="status">
              {t('search.noResults', { query: debounced })}
            </p>
          )}
          <Link
            className={styles.footerLink}
            to={paths.library(debounced)}
            onClick={() => setOpen(false)}
          >
            {t('search.viewAll')}
          </Link>
        </div>
      )}
    </div>
  );
}
