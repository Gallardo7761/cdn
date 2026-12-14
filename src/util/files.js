const LOCAL = window.location.hostname === 'localhost';
export const FILES = LOCAL ? 'https://cdn.killobyte.es/files/' : '/files/';
export const PUBLIC = LOCAL ? 'https://cdn.killobyte.es/files/' : `${window.location.origin}/files/`;
