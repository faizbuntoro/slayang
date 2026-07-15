import type { DocData, EditorSettings, IndexEntry } from './types';

export const INDEX_KEY = 'prezi-kanvas-index-v1';
export const THEME_KEY = 'prezi-kanvas-theme';
export const SETTINGS_KEY = 'prezi-kanvas-settings';
export const CURRENT_DOC_KEY = 'prezi-kanvas-current-doc';

export type Theme = 'dark' | 'light';

export function docKey(id: string): string {
  return id === 'utama' ? 'prezi-kanvas-doc-v1' : 'prezi-kanvas-doc-v1:' + id;
}

export function newId(prefix = 'o'): string {
  return prefix + Math.random().toString(36).slice(2, 9);
}

export function readIndex(): IndexEntry[] {
  try {
    const ix = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
    return Array.isArray(ix) ? ix : [];
  } catch {
    return [];
  }
}

export function saveIndex(ix: IndexEntry[]): void {
  try { localStorage.setItem(INDEX_KEY, JSON.stringify(ix)); } catch {}
}

export function readDoc(id: string): DocData | null {
  try {
    const doc = JSON.parse(localStorage.getItem(docKey(id)) || 'null');
    if (doc && Array.isArray(doc.objects)) return doc as DocData;
    return null;
  } catch {
    return null;
  }
}

export function saveDoc(id: string, doc: DocData): void {
  try { localStorage.setItem(docKey(id), JSON.stringify(doc)); } catch {}
}

export function getTheme(): Theme {
  try {
    if (localStorage.getItem(THEME_KEY) === 'light') return 'light';
  } catch {}
  return 'dark';
}

export function applyTheme(t: Theme): void {
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  document.documentElement.setAttribute('data-theme', t);
}

export function readSettings(): EditorSettings {
  try {
    const st = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (st && typeof st === 'object') return st as EditorSettings;
  } catch {}
  return {};
}

export function saveSettings(st: EditorSettings): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(st)); } catch {}
}
