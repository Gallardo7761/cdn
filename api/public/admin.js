const PUBLIC_URL = 'https://cdn.killobyte.es/files/';
const TEXT_FILE = /\.(json|txt|md|css|js|html|svg|xml|ya?ml|toml|csv)$/i;
const MONACO_URL = 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min';
const FORMATTABLE = ['json', 'css', 'scss', 'less', 'html', 'javascript', 'typescript'];
const IMMUTABLE = /^theme\/\d+\.\d+\.\d+(\/|$)/;

const view = document.getElementById('view');
const show = (...nodes) => view.replaceChildren(...nodes.filter(Boolean));

let editor;
let dirty = false;
let currentHash = location.hash;

// "#/carpeta/sub" navega por el CDN, "#edit=fichero" abre monaco
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
const join = (...parts) => parts.filter(Boolean).join('/');
const parentOf = (p) => p.split('/').slice(0, -1).join('/');
const folderHash = (dir) => `#/${encodePath(dir)}`;
const editHash = (file) => `#edit=${encodePath(file)}`;

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style' || key.startsWith('data')) el.setAttribute(key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), value);
    else el[key] = value;
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

function toast(text, isError = false) {
  const el = h('div', { className: `toast${isError ? ' toast--error' : ''}` },
    h('span', { className: `kb-led${isError ? ' kb-led--err' : ''}` }), text);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), isError ? 7000 : 3500);
}

const askDialog = document.getElementById('ask');

function ask({ eyebrow = '', title, text = '', value, ok = 'Aceptar', danger = false }) {
  const input = document.getElementById('ask-input');
  document.getElementById('ask-eyebrow').textContent = eyebrow;
  document.getElementById('ask-title').textContent = title;
  document.getElementById('ask-text').textContent = text;
  document.getElementById('ask-ok').textContent = ok;
  document.getElementById('ask-field').hidden = value === undefined;
  input.value = value ?? '';
  input.required = value !== undefined;
  askDialog.classList.toggle('is-danger', danger);
  askDialog.returnValue = '';
  askDialog.showModal();
  if (value !== undefined) input.select();
  return new Promise((resolve) => {
    askDialog.addEventListener('close', () => {
      if (askDialog.returnValue !== 'ok') return resolve(null);
      resolve(value !== undefined ? input.value.trim() : true);
    }, { once: true });
  });
}

const errorMessage = (text, status) => {
  try { return JSON.parse(text).error; } catch { return `HTTP ${status}`; }
};

async function api(method, path, { body, json } = {}) {
  const init = json
    ? { method, body: JSON.stringify(json), headers: { 'Content-Type': 'application/json' } }
    : { method, body };
  const res = await fetch(path, init);
  if (!res.ok) throw new Error(errorMessage(await res.text(), res.status));
  return res;
}

function uploadFile(path, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/files/${encodePath(path)}`);
    xhr.upload.onprogress = (e) => onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(errorMessage(xhr.responseText, xhr.status))));
    xhr.onerror = () => reject(new Error('Error de red'));
    xhr.send(file);
  });
}

const formatSize = (bytes) => {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return `${bytes.toFixed(i ? 1 : 0)} ${units[i]}`;
};

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const ago = (date) => {
  const diff = new Date(date) - Date.now();
  for (const [unit, ms] of [['year', 31536e6], ['month', 2592e6], ['week', 6048e5], ['day', 864e5], ['hour', 36e5], ['minute', 6e4]]) {
    if (Math.abs(diff) >= ms || unit === 'minute') return rtf.format(Math.round(diff / ms), unit);
  }
  return '';
};

const KINDS = {
  img: /\.(png|jpe?g|gif|webp|svg|ico|avif)$/i,
  aud: /\.(mp3|ogg|wav|flac|opus|m4a)$/i,
  txt: TEXT_FILE,
  arc: /\.(zip|rar|7z|tar|gz|xz|zst|r2z|jar|mrpack|iso)$/i,
};
const typeTag = (name, isDir) => {
  if (isDir) return h('span', { className: 'ft ft--dir', textContent: 'DIR' });
  const kind = Object.keys(KINDS).find((k) => KINDS[k].test(name)) ?? 'bin';
  const ext = name.includes('.') ? name.split('.').pop() : 'bin';
  return h('span', { className: `ft ft--${kind}`, textContent: ext.slice(0, 4).toUpperCase() });
};

function pathTitle(suffix, path, last) {
  const parts = path.split('/').filter(Boolean);
  return h('h1', { className: 'top__path' },
    h('span', { className: 'top__host', textContent: 'cdn:' }),
    h('a', { href: '#/', textContent: '/' }),
    parts.map((part, i) => [
      i === parts.length - 1 && last ? last(part) : h('a', { href: folderHash(parts.slice(0, i + 1).join('/')), textContent: part }),
      i < parts.length - 1 || !last ? h('span', { className: 'top__sep', textContent: '/' }) : null,
    ]),
    suffix);
}

async function showFolder(dir) {
  const items = await (await api('GET', `/api/files/${encodePath(dir)}`)).json();
  const visible = items.filter((i) => !i.name.endsWith('.sha256'));
  const total = visible.reduce((s, i) => s + (i.type === 'file' ? i.size : 0), 0);

  const run = (action) => async () => {
    try { await action(); } catch (err) { toast(err.message, true); }
  };

  const uploads = h('div', { className: 'uploads kb-card', hidden: true });

  const upload = async (files) => {
    const existing = new Set(items.map((i) => i.name));
    let done = 0;
    uploads.hidden = false;
    for (const file of files) {
      if (existing.has(file.name) && !await ask({
        eyebrow: 'subir', title: `${file.name} ya existe`, text: 'Se sustituirá por el que estás subiendo.', ok: 'Sobrescribir', danger: true,
      })) continue;
      const pct = h('span', { className: 'upload__pct', textContent: '0%' });
      const bar = h('i');
      const row = h('div', { className: 'upload' }, h('span', { className: 'upload__name', textContent: file.name }), pct, h('span', { className: 'upload__bar' }, bar));
      uploads.append(row);
      try {
        await uploadFile(join(dir, file.name), file, (p) => {
          pct.textContent = `${Math.round(p * 100)}%`;
          bar.style.setProperty('--p', `${p * 100}%`);
        });
        row.classList.add('is-done');
        done++;
      } catch (err) {
        row.classList.add('is-err');
        pct.textContent = 'error';
        toast(`${file.name}: ${err.message}`, true);
      }
    }
    if (done) {
      await route();
      toast(`Subido${done === 1 ? '' : 's'} ${done} archivo${done === 1 ? '' : 's'} ✓`);
    }
  };

  const picker = h('input', { type: 'file', multiple: true, hidden: true, onchange: run(() => upload([...picker.files])) });

  const newFolder = run(async () => {
    const name = await ask({ eyebrow: `cdn:/${join(dir)}`, title: 'Nueva carpeta', value: '', ok: 'Crear' });
    if (!name) return;
    await api('POST', `/api/folders/${encodePath(join(dir, name))}`);
    location.hash = folderHash(join(dir, name));
  });

  const move = (path) => run(async () => {
    const to = await ask({ eyebrow: 'mover o renombrar', title: path.split('/').pop(), text: 'Nueva ruta dentro del CDN; puedes cambiar de carpeta.', value: path, ok: 'Mover' });
    if (!to || to === path) return;
    await api('POST', '/api/move', { json: { from: path, to } });
    await route();
    toast(`Movido a ${to} ✓`);
  });

  const remove = (item, path) => run(async () => {
    const isDir = item.type === 'directory';
    const ok = await ask({
      eyebrow: 'borrar', title: `¿Borrar ${path}${isDir ? '/' : ''}?`,
      text: isDir ? 'Se borra la carpeta con todo lo que tenga dentro. No se puede deshacer.' : 'No se puede deshacer.',
      ok: 'Borrar', danger: true,
    });
    if (!ok) return;
    await api('DELETE', `/api/files/${encodePath(path)}`);
    await route();
    toast(`Borrado ${path} ✓`);
  });

  const copyLink = (path) => run(async () => {
    await navigator.clipboard.writeText(PUBLIC_URL + encodePath(path));
    toast('Enlace copiado ✓');
  });

  const row = (item) => {
    const path = join(dir, item.name);
    const isDir = item.type === 'directory';
    const locked = IMMUTABLE.test(path);
    return h('div', { className: 'row', dataName: item.name.toLowerCase() },
      typeTag(item.name, isDir),
      isDir
        ? h('a', { className: 'row__name', href: folderHash(path), textContent: `${item.name}/` })
        : h('a', { className: 'row__name', href: PUBLIC_URL + encodePath(path), target: '_blank', rel: 'noopener', textContent: item.name }),
      h('span', { className: 'row__size', textContent: isDir ? '—' : formatSize(item.size) }),
      h('span', { className: 'row__date', textContent: ago(item.mtime), title: new Date(item.mtime).toLocaleString('es-ES') }),
      h('span', { className: 'row__actions' },
        !isDir && TEXT_FILE.test(item.name) && !locked && h('a', { className: 'act', href: editHash(path), textContent: 'editar' }),
        !isDir && h('button', { className: 'act', textContent: 'enlace', onclick: copyLink(path) }),
        locked
          ? h('span', { className: 'kb-tag kb-tag--accent', title: 'Las versiones publicadas del tema no se tocan', textContent: 'inmutable' })
          : [
            h('button', { className: 'act', textContent: 'mover', onclick: move(path) }),
            h('button', { className: 'act act--danger', textContent: 'borrar', onclick: remove(item, path) }),
          ]));
  };

  const rows = visible.map(row);
  const list = rows.length
    ? h('div', { className: 'files' },
      h('div', { className: 'files__head', ariaHidden: 'true' }, h('span', { textContent: 'tipo' }), h('span', { textContent: 'nombre' }), h('span', { textContent: 'tamaño' }), h('span', { textContent: 'modificado' }), h('span')),
      rows)
    : h('div', { className: 'empty' }, h('b', { textContent: 'Carpeta vacía' }), h('span', { textContent: 'Arrastra archivos aquí o usa «Subir archivos».' }));

  let depth = 0;
  const drop = h('div', {
    className: 'drop',
    dataMsg: `Suelta para subir a cdn:/${dir ? `${dir}/` : ''}`,
    ondragenter: (e) => { e.preventDefault(); depth++; drop.classList.add('over'); },
    ondragover: (e) => e.preventDefault(),
    ondragleave: () => { if (--depth <= 0) { depth = 0; drop.classList.remove('over'); } },
    ondrop: (e) => { e.preventDefault(); depth = 0; drop.classList.remove('over'); run(() => upload([...e.dataTransfer.files]))(); },
  }, list);

  const filter = h('input', {
    type: 'search', placeholder: 'filtrar en esta carpeta…', autocomplete: 'off', spellcheck: false,
    oninput: () => {
      const q = filter.value.trim().toLowerCase();
      for (const r of rows) r.hidden = q && !r.dataset.name.includes(q);
    },
  });

  show(
    h('div', { className: 'top' },
      h('span', { className: 'kb-eyebrow', textContent: `archivos · ${visible.length} elementos${total ? ` · ${formatSize(total)}` : ''}` }),
      pathTitle(null, dir),
      h('div', { className: 'top__actions' },
        picker,
        h('button', { className: 'kb-btn kb-btn--accent kb-btn--sm', textContent: 'Subir archivos', onclick: () => picker.click() }),
        h('button', { className: 'kb-btn kb-btn--sm', textContent: 'Nueva carpeta', onclick: newFolder }))),
    rows.length > 6 ? h('label', { className: 'kb-prompt filter' }, h('span', { className: 'kb-sr', textContent: 'Filtrar' }), filter) : null,
    uploads,
    drop,
    h('p', { className: 'foot' },
      h('span', { textContent: 'arrastra archivos sobre la lista para subirlos aquí' }),
      h('span', { textContent: 'theme/x.y.z es inmutable: publica una versión nueva' })));
}

const isDark = () => (document.documentElement.dataset.kbTheme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';

function paintMonaco(monaco) {
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(`--kb-${name}`).trim();
  monaco.editor.defineTheme('kb', {
    base: isDark() ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: Object.fromEntries(Object.entries({
      'editor.background': color('raised'),
      'editor.foreground': color('ink'),
      'editorLineNumber.foreground': color('faint'),
      'editorLineNumber.activeForeground': color('ink'),
      'editorCursor.foreground': color('accent'),
      'editor.selectionBackground': color('shade'),
      'editor.lineHighlightBackground': color('tint'),
    }).filter(([, value]) => value)),
  });
  monaco.editor.setTheme('kb');
}

let monacoPromise;
function loadMonaco() {
  monacoPromise ??= new Promise((resolve, reject) => {
    window.MonacoEnvironment = {
      getWorkerUrl: () => `data:text/javascript;charset=utf-8,${encodeURIComponent(
        `self.MonacoEnvironment = { baseUrl: '${MONACO_URL}/' }; importScripts('${MONACO_URL}/vs/base/worker/workerMain.js');`)}`,
    };
    const loader = h('script', { src: `${MONACO_URL}/vs/loader.min.js`, onerror: () => reject(new Error('No se pudo cargar Monaco')) });
    loader.onload = () => {
      window.require.config({ paths: { vs: `${MONACO_URL}/vs` } });
      window.require(['vs/editor/editor.main'], () => {
        paintMonaco(window.monaco);
        const repaint = () => requestAnimationFrame(() => paintMonaco(window.monaco));
        document.addEventListener('kb-theme', repaint);
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);
        resolve(window.monaco);
      }, reject);
    };
    document.head.append(loader);
  });
  monacoPromise.catch(() => { monacoPromise = undefined; });
  return monacoPromise;
}

async function showEditor(file) {
  const [text, monaco] = await Promise.all([
    api('GET', `/api/files/${encodePath(file)}`).then((res) => res.text()),
    loadMonaco(),
  ]);

  const mark = h('span', { className: 'dirty', title: 'cambios sin guardar' });
  const state = h('span');
  const setDirty = (value) => {
    dirty = value;
    mark.textContent = value ? ' ●' : '';
    state.textContent = value ? 'cambios sin guardar' : 'guardado';
  };

  const save = async () => {
    try {
      await api('PUT', `/api/files/${encodePath(file)}`, { body: editor.getValue() });
      setDirty(false);
      toast(`Guardado ${file} ✓`);
    } catch (err) {
      toast(err.message, true);
    }
  };

  const container = h('div', { className: 'editor' });
  editor = monaco.editor.create(container, {
    model: monaco.editor.createModel(text, undefined, monaco.Uri.file(file)),
    theme: 'kb',
    automaticLayout: true,
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: 13,
    tabSize: 2,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    padding: { top: 12 },
  });
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, save);
  editor.onDidChangeModelContent(() => setDirty(true));
  setDirty(false);
  const lang = editor.getModel().getLanguageId();
  const format = () => editor.getAction('editor.action.formatDocument').run();

  show(
    h('div', { className: 'top' },
      h('span', { className: 'kb-eyebrow', textContent: `editando · ${lang}${/^config\//.test(file) ? ' · se valida como JSON al guardar' : ''}` }),
      pathTitle(mark, file, (part) => h('span', { textContent: part })),
      h('div', { className: 'top__actions' },
        FORMATTABLE.includes(lang) && h('button', { className: 'kb-btn kb-btn--ghost kb-btn--sm', textContent: 'Formatear', onclick: format }),
        h('a', { className: 'kb-btn kb-btn--sm', href: PUBLIC_URL + encodePath(file), target: '_blank', rel: 'noopener', textContent: 'Ver público ↗' }),
        h('button', { className: 'kb-btn kb-btn--accent kb-btn--sm', textContent: 'Guardar', onclick: save }))),
    h('div', { className: 'editor-wrap' },
      h('div', { className: 'editor-bar' },
        h('span', {}, h('a', { href: folderHash(parentOf(file)), textContent: '← volver a la carpeta' })),
        h('span', {}, state, ' · ', h('kbd', { textContent: 'Ctrl' }), '+', h('kbd', { textContent: 'S' }), ' guarda')),
      container));
  editor.focus();
}

function markTab() {
  const hash = decodeURIComponent(location.hash);
  const current = hash.startsWith('#edit=') ? hash.slice('#edit='.length) : 'files';
  for (const a of document.querySelectorAll('.tabs a')) {
    a.classList.toggle('is-on', a.dataset.tab === current || (a.dataset.tab === 'files' && !hash.startsWith('#edit=config/')));
  }
}

async function route() {
  if (dirty && location.hash !== currentHash) {
    const leave = await ask({ eyebrow: 'editor', title: 'Hay cambios sin guardar', text: 'Si sales ahora se pierden.', ok: 'Salir sin guardar', danger: true });
    if (!leave) { history.replaceState(null, '', currentHash); return; }
  }
  currentHash = location.hash;
  dirty = false;
  editor?.getModel()?.dispose();
  editor?.dispose();
  editor = undefined;
  markTab();
  const hash = decodeURIComponent(location.hash);
  try {
    if (hash.startsWith('#edit=')) await showEditor(hash.slice('#edit='.length));
    else await showFolder(hash.replace(/^#\/?/, '').replace(/\/$/, ''));
  } catch (err) {
    show(h('div', { className: 'empty' }, h('b', { textContent: 'No se ha podido abrir' }), h('span', { textContent: err.message }), h('a', { href: '#/', textContent: 'volver al inicio' })));
  }
}

addEventListener('hashchange', route);
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
route();

api('GET', '/api/me').then((res) => res.json()).then(({ user }) => {
  document.querySelector('.who').replaceChildren(h('span', { className: 'kb-led' }), `@${user}`);
}).catch(() => {});
