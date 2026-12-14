import { useEffect, useState } from 'react';
import { extOf, formatBytes, formatDate, kindOf } from '@/util/format';
import { FILES, PUBLIC } from '@/util/files';

const TEXT_LIMIT = 6000;

const snippetFor = (ext, url, name) => {
  if (ext === 'css') return `<link rel="stylesheet" href="${url}">`;
  if (ext === 'js' || ext === 'mjs') return `<script type="module" src="${url}"></script>`;
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(ext)) return `<img src="${url}" alt="${name}">`;
  return `curl -LO ${url}`;
};

const useCopy = () => {
  const [copied, setCopied] = useState(null);
  const copy = (what, text) => {
    navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1400);
  };
  return [copied, copy];
};

function TextPreview({ src, size }) {
  const [text, setText] = useState(null);
  useEffect(() => {
    let alive = true;
    fetch(src, { headers: { Range: `bytes=0-${TEXT_LIMIT - 1}` } })
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((t) => {
        if (!alive) return;
        let out = t.slice(0, TEXT_LIMIT);
        if (src.endsWith('.json') && size <= TEXT_LIMIT) { try { out = JSON.stringify(JSON.parse(out), null, 2); } catch { /* tal cual */ } }
        setText(out);
      })
      .catch(() => alive && setText(false));
    return () => { alive = false; };
  }, [src, size]);

  if (text === null) return <p className="kb-muted">leyendo…</p>;
  if (text === false) return <p className="kb-muted">no se ha podido leer</p>;
  return (
    <>
      <pre className="preview__text">{text}</pre>
      {size > TEXT_LIMIT && <p className="preview__note">primeros {formatBytes(TEXT_LIMIT)} de {formatBytes(size)}</p>}
    </>
  );
}

function FontPreview({ src }) {
  const [family, setFamily] = useState(null);
  useEffect(() => {
    const name = `preview-${Math.random().toString(36).slice(2)}`;
    const face = new FontFace(name, `url(${src})`);
    face.load().then((f) => { document.fonts.add(f); setFamily(name); }).catch(() => setFamily(false));
    return () => document.fonts.delete(face);
  }, [src]);
  if (family === null) return <p className="kb-muted">cargando fuente…</p>;
  if (family === false) return <p className="kb-muted">no se ha podido cargar</p>;
  return <p className="preview__font" style={{ fontFamily: family }}>Aa Ññ Çç<br />0123456789<br />{'{ } [ ] => != <='}</p>;
}

function Body({ kind, src, size, name }) {
  if (kind === 'img') return <div className="preview__img"><img src={src} alt={name} /></div>;
  if (kind === 'aud') return <audio className="preview__media" src={src} controls preload="none" />;
  if (kind === 'vid') return <video className="preview__media" src={src} controls preload="metadata" />;
  if (kind === 'txt') return <TextPreview src={src} size={size} />;
  if (kind === 'fnt') return <FontPreview src={src} />;
  return <p className="preview__none">sin vista previa para este tipo</p>;
}

export default function Preview({ item, onClose }) {
  const name = item.path.split('/').pop();
  const ext = extOf(name);
  const { kind, label } = kindOf(name, false);
  const src = `${FILES}${item.path}`;
  const url = `${PUBLIC}${item.path}`;
  const [copied, copy] = useCopy();
  const [hash, setHash] = useState(null);

  const loadHash = async () => {
    setHash('…');
    try {
      const r = await fetch(`${src}.sha256`);
      const t = await r.text();
      if (!r.ok || /<html|<!doctype/i.test(t)) throw new Error();
      setHash(t.split(/\s/)[0]);
    } catch {
      setHash(false);
    }
  };

  return (
    <aside className="preview kb-card" aria-label={`Detalles de ${name}`}>
      <div className="preview__head">
        <span className={`ft ft--${kind}`}>{label}</span>
        <b className="preview__name">{name}</b>
        <button className="preview__close" onClick={onClose} aria-label="Cerrar">esc</button>
      </div>

      <div className="preview__body">
        <Body kind={kind} src={src} size={item.size} name={name} />
      </div>

      <dl className="kb-kv preview__kv">
        <div><dt>tamaño</dt><span className="kb-kv__fill" /><dd>{formatBytes(item.size)}{item.size > 1023 && <span className="kb-muted"> ({item.size.toLocaleString('es-ES')} B)</span>}</dd></div>
        <div><dt>modificado</dt><span className="kb-kv__fill" /><dd>{formatDate(item.mtime)}</dd></div>
        <div><dt>tipo</dt><span className="kb-kv__fill" /><dd>.{ext || '—'}</dd></div>
      </dl>

      <div className="preview__field">
        <span className="preview__label">enlace</span>
        <code className="preview__code">{url}</code>
      </div>
      <div className="preview__field">
        <span className="preview__label">{snippetFor(ext, url, name).startsWith('curl') ? 'descargar' : 'incrustar'}</span>
        <code className="preview__code">{snippetFor(ext, url, name)}</code>
      </div>
      {item.hasHash && (
        <div className="preview__field">
          <span className="preview__label">sha-256</span>
          {hash === null && <button onClick={loadHash}>mostrar</button>}
          {hash === '…' && <span className="kb-muted">leyendo…</span>}
          {hash === false && <span className="kb-muted">no disponible</span>}
          {hash && hash !== '…' && <code className="preview__code preview__hash" onClick={() => copy('hash', hash)} title="Copiar">{hash}</code>}
        </div>
      )}

      <div className="preview__actions">
        <a className="kb-btn kb-btn--accent kb-btn--sm" href={src} download>Descargar</a>
        <button className="kb-btn kb-btn--sm" onClick={() => copy('url', url)}>{copied === 'url' ? 'Copiado ✓' : 'Copiar enlace'}</button>
        <button className="kb-btn kb-btn--sm kb-btn--ghost" onClick={() => copy('snip', snippetFor(ext, url, name))}>{copied === 'snip' ? 'Copiado ✓' : 'Copiar snippet'}</button>
        {copied === 'hash' && <span className="kb-muted">hash copiado ✓</span>}
      </div>
    </aside>
  );
}
