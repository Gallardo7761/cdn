import { ago, formatBytes, formatDate, kindOf } from '@/util/format';

export default function FileItem({ idx, item, path, selected, maxSize, onOpen }) {
  const isDir = item.type === 'directory';
  const { kind, label } = kindOf(item.name, isDir);
  const href = isDir ? `/${path}/` : `/files/${path}`;

  return (
    <div className={`row${selected ? ' is-selected' : ''}`} role="listitem" data-idx={idx}>
      <span className={`ft ft--${kind}`}>{label}</span>
      <a
        className="row__name"
        href={href}
        onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); onOpen(item); }}
      >
        {item.isGlobal ? <><span className="kb-muted">{path.split('/').slice(0, -1).join('/')}/</span>{path.split('/').pop()}</> : item.name}
        {isDir && <span className="kb-muted">/</span>}
      </a>
      <span className="row__size">
        {!isDir && <i className="row__bar" style={{ '--w': `${Math.max(2, ((item.size ?? 0) / maxSize) * 100)}%` }} />}
        {isDir ? '—' : formatBytes(item.size)}
      </span>
      <span className="row__date" title={formatDate(item.mtime)}>{ago(item.mtime)}</span>
    </div>
  );
}
