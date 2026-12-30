// Colour themes from the Tableful design. The choice is remembered in this browser.
export const THEMES = [
  { id: 'lagoon', label: 'Lagoon', a: '#0a5f66', b: '#ffc640' },
  { id: 'sky', label: 'Sky', a: '#2450cf', b: '#ffc640' },
  { id: 'tomato', label: 'Tomato', a: '#bf331f', b: '#ffc640' },
  { id: 'leaf', label: 'Leaf', a: '#22693c', b: '#ffc640' },
];

const KEY = 'tableful_theme';

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'lagoon'; } catch { return 'lagoon'; }
}

export function applyTheme(id) {
  const root = document.documentElement;
  if (id === 'lagoon') delete root.dataset.theme;
  else root.dataset.theme = id;
  try { localStorage.setItem(KEY, id); } catch { /* storage unavailable */ }
}

// Saved (hearted) restaurants, kept in this browser
const SAVED_KEY = 'tableful_saved';

export function getSaved() {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch { return []; }
}

export function setSaved(ids) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(ids)); } catch { /* storage unavailable */ }
}
