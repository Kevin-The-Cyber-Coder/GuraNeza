import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { EmptyState, ErrorState, Loader } from './Common';

/** Pick the first array out of the common API envelope shapes. */
export const pickList = (data, keys = []) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  const candidates = [...keys, 'items', 'records', 'results', 'list', 'data'];
  for (const key of candidates) {
    if (Array.isArray(data[key])) return data[key];
  }
  return [];
};

/** Pick a nested object (for example a reviews summary) from an API response. */
export const pickObject = (data, ...keys) => {
  if (!data || typeof data !== 'object') return null;
  for (const key of keys) {
    const value = data[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  }
  return null;
};

/** Small fetch state helper shared by all Phase 2 screens. */
export const useResource = (fetcher, deps = []) => {
  const latest = useRef(fetcher);
  latest.current = fetcher;
  const [state, setState] = useState({ data: null, loading: true, error: '' });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const data = await latest.current();
      setState({ data, loading: false, error: '' });
      return data;
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error: error?.message || 'Unable to load records.' }));
      return null;
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  return {
    ...state,
    load,
    setData: (data) => setState((prev) => ({ ...prev, data })),
  };
};

export const PageHeader = ({ eyebrow, title, description, actions }) => (
  <div className="page-header-block">
    <div>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="page-header-block__actions">{actions}</div>}
  </div>
);

export const Notice = ({ tone = 'info', title, children }) => (
  <div className={`resource-notice resource-notice--${tone}`}>
    {title && <strong>{title}</strong>}
    {children && <div className="resource-notice__body">{children}</div>}
  </div>
);

/** Display only values actually returned by a config endpoint. */
export const ConfigRows = ({ config }) => {
  if (!config || typeof config !== 'object') return null;
  const rows = Object.entries(config).filter(([, value]) =>
    value === null || value === undefined || ['string', 'number', 'boolean'].includes(typeof value)
  );
  if (rows.length === 0) return null;
  return (
    <div className="config-grid">
      {rows.map(([key, value]) => (
        <div className="config-row" key={key}>
          <span>{key}</span>
          <strong>{value === null || value === undefined ? '—' : String(value)}</strong>
        </div>
      ))}
    </div>
  );
};

/**
 * Loading / error / empty handling for a table or card list.
 * Columns: [{ key, label, render: (item, index) => ReactNode }]
 */
export const ResourcePanel = ({
  eyebrow,
  title,
  description,
  actions,
  toolbar,
  loading,
  error,
  onRetry,
  onRefresh,
  items = [],
  columns = [],
  keyField = '_id',
  renderCard,
  emptyTitle = 'No records yet',
  emptyMessage = 'There are no records to show yet.',
  emptyAction,
  emptyTo,
  emptyOnClick,
  footer,
}) => {
  const keyOf = typeof keyField === 'function' ? keyField : (item) => item?.[keyField];

  return (
    <section className="admin-card resource-panel">
      <div className="admin-card__head">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          {title && <h3>{title}</h3>}
          {description && <p>{description}</p>}
        </div>
        {(actions || onRefresh) && (
          <div className="resource-panel__head-actions">
            {actions}
            {onRefresh && (
              <button type="button" className="btn btn--outline btn--sm" onClick={onRefresh} disabled={loading}>
                <RefreshCw size={14} /> Refresh
              </button>
            )}
          </div>
        )}
      </div>

      {toolbar}

      {loading ? (
        <Loader label="Loading records..." />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry || onRefresh} />
      ) : items.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          message={emptyMessage}
          action={emptyAction}
          to={emptyTo}
          onClick={emptyOnClick}
        />
      ) : renderCard ? (
        <div className="resource-panel__cards">{items.map((item, i) => renderCard(item, i))}</div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={keyOf(item) ?? i}>
                  {columns.map((column) => (
                    <td key={column.key}>
                      {column.render ? column.render(item, i) : item?.[column.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {footer}
    </section>
  );
};
