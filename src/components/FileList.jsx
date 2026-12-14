import FileItem from './FileItem';

export default function FileList({ items, loading, error, currentPath, selectedPath, pathOf, onOpen, onUp }) {
  if (loading) return <p className="kb-muted list-msg">Consultando CDN…</p>;
  if (error === 'HTTP 403') return <p className="list-msg">Este directorio no tiene índice público: sus ficheros se sirven, pero no se listan. <a href="#" onClick={(e) => { e.preventDefault(); onUp(); }}>Volver arriba</a></p>;
  if (error) return <p className="list-msg">Error al cargar archivos: {error}</p>;

  const showParent = currentPath && !items[0]?.isGlobal;
  const maxSize = Math.max(1, ...items.map((i) => i.size ?? 0));

  return (
    <div className="files" role="list">
      <div className="files__head" aria-hidden="true">
        <span>tipo</span><span>nombre</span><span className="files__size">tamaño</span><span>modificado</span>
      </div>
      {showParent && (
        <div className="row row--up" role="listitem">
          <span className="ft ft--dir">..</span>
          <a className="row__name" href="#" onClick={(e) => { e.preventDefault(); onUp(); }}>../</a>
          <span className="row__size kb-muted">directorio superior</span>
        </div>
      )}
      {items.map((item, i) => (
        <FileItem
          key={item.name}
          idx={i}
          item={item}
          path={pathOf(item)}
          selected={selectedPath === pathOf(item)}
          maxSize={maxSize}
          onOpen={onOpen}
        />
      ))}
      {items.length === 0 && <p className="kb-muted list-msg">Directorio vacío o sin coincidencias.</p>}
    </div>
  );
}
