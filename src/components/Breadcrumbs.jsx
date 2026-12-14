export default function Breadcrumbs({ currentPath, search, onNavigate, onSearchChange, searchRef, resultCount }) {
  const parts = currentPath.split('/').filter(Boolean);
  const link = (label, target, key) => (
    <a key={key} href={`/${target}`} onClick={(e) => { e.preventDefault(); onNavigate(target); }}>{label}</a>
  );

  return (
    <div className="pathbar">
      <span className="kb-eyebrow">{search.trim() ? `búsqueda global · ${resultCount} resultados` : 'índice de'}</span>
      <h1 className="pathbar__path">
        <span className="pathbar__host">cdn:</span>
        {link('/', '', 'root')}
        {parts.map((folder, index) => (
          <span key={index}>
            {index === parts.length - 1
              ? <span className="pathbar__here">{folder}</span>
              : link(folder, parts.slice(0, index + 1).join('/') + '/', index)}
            <span className="pathbar__sep">/</span>
          </span>
        ))}
      </h1>
      <label className="kb-prompt pathbar__search">
        <span className="kb-sr">Buscar fichero en todo el CDN</span>
        <input
          ref={searchRef}
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="buscar en todo el CDN…"
          autoComplete="off"
          spellCheck="false"
        />
        <kbd>/</kbd>
      </label>
    </div>
  );
}
