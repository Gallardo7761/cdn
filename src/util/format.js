export function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '-';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i ? 1 : 0)} ${sizes[i]}`;
}

// nginx da la fecha como texto HTTP y el índice global como epoch en segundos
export const toDate = (mtime) => {
  if (!mtime) return null;
  return /^\d+(\.\d+)?$/.test(String(mtime)) ? new Date(parseFloat(mtime) * 1000) : new Date(mtime);
};

export const formatDate = (mtime) => toDate(mtime)?.toLocaleString('es-ES', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
}) ?? '-';

const RTF = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const STEPS = [['year', 31536e6], ['month', 2592e6], ['week', 6048e5], ['day', 864e5], ['hour', 36e5], ['minute', 6e4]];
export const ago = (mtime) => {
  const d = toDate(mtime);
  if (!d) return '-';
  const diff = d - Date.now();
  for (const [unit, ms] of STEPS) {
    if (Math.abs(diff) >= ms || unit === 'minute') return RTF.format(Math.round(diff / ms), unit);
  }
  return '';
};

const KINDS = {
  img: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'avif'],
  aud: ['mp3', 'ogg', 'wav', 'flac', 'opus', 'm4a'],
  vid: ['mp4', 'webm', 'mkv', 'mov'],
  txt: ['css', 'js', 'mjs', 'json', 'txt', 'md', 'html', 'xml', 'yaml', 'yml', 'toml', 'sh', 'conf', 'ini', 'csv', 'sha256', 'log'],
  fnt: ['woff', 'woff2', 'ttf', 'otf'],
  arc: ['zip', 'rar', '7z', 'tar', 'gz', 'xz', 'zst', 'r2z', 'jar', 'mrpack', 'iso'],
};

export const extOf = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '');

export const kindOf = (name, isDir) => {
  if (isDir) return { kind: 'dir', label: 'DIR' };
  const ext = extOf(name);
  const kind = Object.keys(KINDS).find((k) => KINDS[k].includes(ext)) ?? 'bin';
  return { kind, label: (ext || 'bin').slice(0, 4).toUpperCase() };
};
