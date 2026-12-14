import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Header from './components/Header';
import Breadcrumbs from './components/Breadcrumbs';
import FileList from './components/FileList';
import Preview from './components/Preview';
import { FILES } from './util/files';

const getPathFromUrl = () => {
  const path = window.location.pathname;
  if (path === '/') return '';
  return decodeURI(path.slice(1));
};

const byTypeThenName = (a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1);

export default function App() {
  const [currentPath, setCurrentPath] = useState(getPathFromUrl());
  const [listing, setListing] = useState({ items: [], hashes: new Set() });
  const [globalItems, setGlobalItems] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const searchRef = useRef(null);

  useEffect(() => {
    const handlePopState = () => { setCurrentPath(getPathFromUrl()); setSelected(null); };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let alive = true;
    async function fetchDirectory() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${FILES}${currentPath}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!alive) return;
        // los .sha256 no se listan: sirven para saber qué ficheros tienen hash
        const hashes = new Set(data.filter((i) => i.name.endsWith('.sha256')).map((i) => i.name.slice(0, -7)));
        setListing({ items: data.filter((i) => !i.name.endsWith('.sha256') && i.name !== 'global_index.json'), hashes });
      } catch (err) {
        if (alive) { setError(err.message); setListing({ items: [], hashes: new Set() }); }
      } finally {
        if (alive) setLoading(false);
      }
    }
    fetchDirectory();
    return () => { alive = false; };
  }, [currentPath]);

  const handleSearchChange = async (text) => {
    setSearch(text);
    if (text.trim().length > 0 && !globalItems) {
      try {
        const res = await fetch(`${FILES}global_index.json`);
        if (res.ok) setGlobalItems(await res.json());
      } catch (err) {
        console.error('Error reading index', err);
      }
    }
  };

  const items = useMemo(() => {
    if (search.trim() !== '') {
      if (!globalItems) return [];
      const q = search.toLowerCase();
      return globalItems
        .filter((item) => !item.name.endsWith('.sha256') && item.name.toLowerCase().includes(q))
        .map((item) => ({ ...item, isGlobal: true }))
        .slice(0, 100);
    }
    return [...listing.items].sort(byTypeThenName);
  }, [listing, search, globalItems]);

  const pathOf = useCallback((item) => (item.isGlobal ? item.name : `${currentPath}${item.name}`), [currentPath]);

  const handleNavigate = useCallback((path) => {
    setCurrentPath(path);
    setSearch('');
    setSelected(null);
    window.history.pushState({}, '', `/${path}`);
  }, []);

  const open = useCallback((item) => {
    if (item.type === 'directory') handleNavigate(`${pathOf(item)}/`);
    else setSelected({ ...item, path: pathOf(item), hasHash: item.isGlobal || listing.hashes.has(item.name) });
  }, [handleNavigate, pathOf, listing.hashes]);

  const up = useCallback(() => {
    if (!currentPath) return;
    const parent = currentPath.split('/').filter(Boolean).slice(0, -1).join('/');
    handleNavigate(parent && `${parent}/`);
  }, [currentPath, handleNavigate]);

  useEffect(() => {
    const onKey = (e) => {
      const typing = e.target instanceof Element && e.target.matches('input, textarea, select');
      if (e.key === '/' && !typing) { e.preventDefault(); searchRef.current?.focus(); return; }
      if (e.key === 'Escape') { setSelected(null); if (typing) { handleSearchChange(''); e.target.blur(); } return; }
      if (typing && !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || !items.length) return;

      const idx = selected ? items.findIndex((i) => pathOf(i) === selected.path) : -1;
      const focusIdx = Number(document.activeElement?.closest('[data-idx]')?.dataset.idx ?? idx);
      const move = (d) => {
        e.preventDefault();
        const next = Math.max(0, Math.min(items.length - 1, (focusIdx < 0 ? (d > 0 ? -1 : items.length) : focusIdx) + d));
        document.querySelector(`[data-idx="${next}"] .row__name`)?.focus();
        if (items[next].type !== 'directory') open(items[next]);
      };
      if (e.key === 'ArrowDown' || e.key === 'j') move(1);
      else if (e.key === 'ArrowUp' || e.key === 'k') move(-1);
      else if (e.key === 'Backspace' && !typing) { e.preventDefault(); up(); }
      else if (e.key === 'Enter' && typing && items[0]) open(items[0]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const total = listing.items.reduce((s, i) => s + (i.size ?? 0), 0);

  return (
    <div className="kb-shell">
      <Header count={listing.items.length} />

      <main className="kb-container cdn">
        <Breadcrumbs
          currentPath={currentPath}
          search={search}
          onNavigate={handleNavigate}
          onSearchChange={handleSearchChange}
          searchRef={searchRef}
          resultCount={items.length}
        />

        <div className={`cdn__body${selected ? ' has-preview' : ''}`}>
          <FileList
            items={items}
            loading={loading || (search.trim() && !globalItems)}
            error={error}
            currentPath={currentPath}
            selectedPath={selected?.path}
            pathOf={pathOf}
            onOpen={open}
            onUp={up}
          />
          {selected && <Preview key={selected.path} item={selected} onClose={() => setSelected(null)} />}
        </div>

        <p className="cdn__foot">
          <span>nginx · cdn.killobyte.es · {listing.items.length} elementos{total ? ` · ${(total / 1048576).toFixed(1)} MB aquí` : ''}</span>
          <span className="cdn__keys"><kbd>↑</kbd><kbd>↓</kbd> moverse · <kbd>↵</kbd> abrir · <kbd>⌫</kbd> subir · <kbd>/</kbd> buscar</span>
        </p>
      </main>

      <kb-footer />
    </div>
  );
}
